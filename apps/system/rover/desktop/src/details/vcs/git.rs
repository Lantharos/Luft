use std::collections::HashMap;
use std::ffi::OsString;
use std::path::Path;

use luft_i18n::t;

use super::command::{args, reading, run_bytes, run_text_with_codes};
use super::{Statuses, VcsFileStatus, relative_path};
use crate::l10n::L10N;

#[derive(Default)]
pub(super) struct Status {
    pub files: Statuses,
    renamed_from: HashMap<String, String>,
    pub branch: Option<String>,
    pub ahead: Option<usize>,
    pub behind: Option<usize>,
}

impl Status {
    fn is_new(&self, file: &str) -> bool {
        matches!(
            self.files.get(file),
            Some(VcsFileStatus::Untracked | VcsFileStatus::Added)
        ) || Path::new(file).ancestors().skip(1).any(|folder| {
            folder
                .to_str()
                .and_then(|folder| self.files.get(folder))
                .is_some_and(|status| *status == VcsFileStatus::Untracked)
        })
    }

    fn read_header(&mut self, header: &str) {
        if let Some(head) = header.strip_prefix("branch.head ") {
            self.branch = (head != "(detached)").then(|| head.to_owned());
        } else if let Some(counts) = header.strip_prefix("branch.ab ") {
            let mut counts = counts
                .split(' ')
                .map(|count| count.get(1..).and_then(|count| count.parse().ok()));
            self.ahead = counts.next().flatten();
            self.behind = counts.next().flatten();
        }
    }
}

pub(super) fn status(root: &Path) -> Result<Status, String> {
    let output = run_bytes(
        root,
        reading(&[
            "status",
            "--porcelain=v2",
            "--branch",
            "-z",
            "--untracked-files=normal",
        ]),
        &[0],
    )?;
    let mut records = output
        .split(|byte| *byte == 0)
        .map(String::from_utf8_lossy)
        .filter(|record| !record.is_empty());
    let mut status = Status::default();
    while let Some(record) = records.next() {
        let Some((kind, rest)) = record.split_once(' ') else {
            continue;
        };
        let changed = |fields: usize| {
            let mut parts = rest.splitn(fields, ' ');
            let mut state = parts.next()?.chars();
            let state = (state.next()?, state.next()?);
            Some((parts.last()?.to_owned(), state))
        };
        let entry = match kind {
            "#" => {
                status.read_header(rest);
                None
            }
            "1" => changed(8).map(|(path, (x, y))| (path, file_status(x, y))),
            "2" => {
                let origin = records.next();
                changed(9).map(|(path, (x, y))| {
                    let state = file_status(x, y);
                    if let (VcsFileStatus::Renamed, Some(origin)) = (state, origin) {
                        status
                            .renamed_from
                            .insert(path.clone(), origin.into_owned());
                    }
                    (path, state)
                })
            }
            "u" => changed(10).map(|(path, _)| (path, VcsFileStatus::Conflicted)),
            "?" => Some((folder_or_file(rest), VcsFileStatus::Untracked)),
            "!" => Some((folder_or_file(rest), VcsFileStatus::Ignored)),
            _ => None,
        };
        status.files.extend(entry);
    }
    Ok(status)
}

fn folder_or_file(path: &str) -> String {
    path.strip_suffix('/').unwrap_or(path).to_owned()
}

pub(super) fn diff(root: &Path, file_path: Option<String>) -> Result<String, String> {
    let file = file_path.as_deref().map(|path| relative_path(root, path));
    let with_file = |base: &[&str]| {
        let mut command = reading(base);
        command.extend(file.iter().map(|file| literal(file)));
        command
    };
    let diff = run_text_with_codes(
        root,
        with_file(&["diff", "--no-ext-diff", "--no-textconv", "HEAD", "--"]),
        &[0],
    )
    .or_else(|_| {
        run_text_with_codes(
            root,
            with_file(&["diff", "--no-ext-diff", "--no-textconv", "--"]),
            &[0],
        )
    })?;
    let Some(file) = file.filter(|_| diff.trim().is_empty()) else {
        return Ok(diff);
    };
    if !root.join(&file).is_file() || !status(root).is_ok_and(|status| status.is_new(&file)) {
        return Ok(diff);
    }
    run_text_with_codes(
        root,
        reading(&[
            "diff",
            "--no-index",
            "--no-ext-diff",
            "--no-textconv",
            "--",
            "/dev/null",
            &file,
        ]),
        &[0, 1],
    )
}

pub(super) fn save(root: &Path, message: &str, files: &[String]) -> Result<(), String> {
    if files.is_empty() {
        run(root, &["add", "-A"])?;
        return run(root, &["commit", "-m", message]).map(|_| ());
    }
    let status = status(root)?;
    let exists = |file: &&str| root.join(file).symlink_metadata().is_ok();
    let (present, mut missing): (Vec<&str>, Vec<&str>) =
        files.iter().map(String::as_str).partition(exists);
    missing.extend(
        files
            .iter()
            .filter_map(|file| status.renamed_from.get(file))
            .map(String::as_str)
            .filter(|origin| !exists(origin)),
    );
    run_on(root, &["add", "--"], &present)?;
    if finishing_merge(root) {
        run_on(
            root,
            &["rm", "-r", "--cached", "--quiet", "--ignore-unmatch", "--"],
            &missing,
        )?;
        return run(root, &["commit", "-m", message]).map(|_| ());
    }
    let chosen = [present, missing].concat();
    run_on(root, &["commit", "--only", "-m", message, "--"], &chosen)
}

/// Git commits everything staged when it ends a merge or cherry-pick, and refuses to be given files.
fn finishing_merge(root: &Path) -> bool {
    ["MERGE_HEAD", "CHERRY_PICK_HEAD"]
        .iter()
        .any(|head| run(root, &["rev-parse", "--quiet", "--verify", head]).is_ok())
}

fn literal(file: &str) -> OsString {
    format!(":(literal){file}").into()
}

fn run_on(root: &Path, values: &[&str], files: &[&str]) -> Result<(), String> {
    if files.is_empty() {
        return Ok(());
    }
    let mut command = args(values);
    command.extend(files.iter().map(|file| literal(file)));
    run_text_with_codes(root, command, &[0]).map(|_| ())
}

pub(super) fn sync(root: &Path) -> Result<(), String> {
    let status = status(root)?;
    if status
        .files
        .values()
        .any(|status| *status == VcsFileStatus::Conflicted)
    {
        return Err(t!(L10N, "rover-vcs-conflicts"));
    }
    if status
        .files
        .values()
        .any(|status| *status != VcsFileStatus::Ignored)
    {
        return Err(t!(L10N, "rover-vcs-uncommitted"));
    }
    let has_upstream = status.ahead.is_some() || status.behind.is_some();
    let (ahead, behind) = (status.ahead.unwrap_or(0), status.behind.unwrap_or(0));
    if ahead > 0 && behind > 0 {
        return Err(t!(L10N, "rover-vcs-behind"));
    }
    if behind > 0 {
        run(root, &["pull", "--rebase"])?;
    }
    if ahead > 0 || !has_upstream {
        run(root, &["push"])?;
    }
    Ok(())
}

fn run(root: &Path, values: &[&str]) -> Result<String, String> {
    run_text_with_codes(root, args(values), &[0])
}

fn file_status(x: char, y: char) -> VcsFileStatus {
    match (x, y) {
        ('D', _) | (_, 'D') => VcsFileStatus::Deleted,
        ('R', _) | (_, 'R') => VcsFileStatus::Renamed,
        ('A', _) | (_, 'A') => VcsFileStatus::Added,
        _ => VcsFileStatus::Modified,
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    fn repository() -> tempfile::TempDir {
        let folder = tempfile::tempdir().unwrap();
        for command in [
            &["init", "--quiet"][..],
            &["config", "user.name", "Rover"],
            &["config", "user.email", "rover@example.com"],
            &["config", "commit.gpgsign", "false"],
        ] {
            run(folder.path(), command).unwrap();
        }
        folder
    }

    fn write(root: &Path, files: &[&str]) {
        for file in files {
            fs::write(root.join(file), format!("{file}\n").repeat(20)).unwrap();
        }
    }

    fn last_commit(root: &Path) -> Vec<String> {
        let shown = run(
            root,
            &["show", "--no-renames", "--format=", "--name-status", "HEAD"],
        );
        shown.unwrap().lines().map(str::to_owned).collect()
    }

    fn chosen(files: &[&str]) -> Vec<String> {
        files.iter().map(|file| (*file).to_owned()).collect()
    }

    #[test]
    fn saves_the_chosen_files_and_nothing_else() {
        let folder = repository();
        let root = folder.path();
        write(root, &["first", "deleted", "removed", "old"]);
        save(root, "First", &chosen(&["first"])).unwrap();
        assert_eq!(last_commit(root), ["A\tfirst"]);
        save(root, "The rest", &[]).unwrap();

        write(root, &["staged", "new[1]", "new1"]);
        run(root, &["add", "staged"]).unwrap();
        run(root, &["rm", "--quiet", "removed"]).unwrap();
        run(root, &["mv", "old", "renamed"]).unwrap();
        fs::remove_file(root.join("deleted")).unwrap();
        save(
            root,
            "Chosen",
            &chosen(&["new[1]", "deleted", "removed", "renamed"]),
        )
        .unwrap();
        assert_eq!(
            last_commit(root),
            [
                "D\tdeleted",
                "A\tnew[1]",
                "D\told",
                "D\tremoved",
                "A\trenamed"
            ]
        );
        assert!(status(root).unwrap().files.contains_key("staged"));
    }

    #[test]
    fn finishes_a_merge_with_the_files_that_settle_it() {
        let folder = repository();
        let root = folder.path();
        write(root, &["shared", "dropped"]);
        save(root, "First", &[]).unwrap();
        run(root, &["branch", "other"]).unwrap();
        fs::write(root.join("shared"), "mine\n").unwrap();
        save(root, "Mine", &[]).unwrap();
        run(root, &["checkout", "--quiet", "other"]).unwrap();
        fs::write(root.join("shared"), "theirs\n").unwrap();
        save(root, "Theirs", &[]).unwrap();
        run(root, &["merge", "--quiet", "-"]).unwrap_err();
        fs::write(root.join("shared"), "both\n").unwrap();
        fs::remove_file(root.join("dropped")).unwrap();
        save(root, "Both", &chosen(&["shared", "dropped"])).unwrap();
        assert!(status(root).unwrap().files.is_empty());
        run(root, &["rev-parse", "--verify", "HEAD^2"]).unwrap();
    }
}
