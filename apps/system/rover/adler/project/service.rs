use std::cell::Cell;
use std::collections::BTreeMap;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Component, Path, PathBuf};
use std::rc::Rc;

use gio::{File, glib, prelude::*};
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{Sender, l10n::L10N};

#[path = "../../desktop/src/details/vcs/command.rs"]
mod command;
#[path = "../../desktop/src/details/vcs/git.rs"]
mod git;

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum VcsFileStatus {
    Modified,
    Added,
    Deleted,
    Renamed,
    Untracked,
    Ignored,
    Conflicted,
}

type Statuses = BTreeMap<String, VcsFileStatus>;

fn relative_path(root: &Path, path: &str) -> String {
    let path = Path::new(path);
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .into_owned()
}

#[derive(Serialize)]
pub(super) struct Project {
    name: String,
    address: String,
    key: String,
    #[serde(skip)]
    root: PathBuf,
}

pub(super) fn discover(folder: &File) -> Option<Project> {
    if !folder.is_native() {
        return None;
    }
    let home = glib::home_dir();
    let path = folder.path()?;
    let root = path
        .ancestors()
        .take_while(|dir| *dir != home && dir.parent().is_some())
        .find(|dir| dir.join(".git").exists())?
        .canonicalize()
        .ok()?;
    let folder = fs::metadata(&root).ok()?;
    let git = fs::symlink_metadata(root.join(".git")).ok()?;
    if !git.is_dir() && !git.is_file() {
        return None;
    }
    let file = File::for_path(&root);
    let key = format!(
        "{}:{}:{}:{}:{}:{}:{}",
        file.uri(),
        folder.dev(),
        folder.ino(),
        git.dev(),
        git.ino(),
        if git.is_file() { git.ctime() } else { 0 },
        if git.is_file() { git.ctime_nsec() } else { 0 }
    );
    Some(Project {
        name: glib::filename_display_name(root.file_name()?).into(),
        address: file.parse_name().into(),
        key,
        root,
    })
}

#[derive(Deserialize)]
struct Request {
    id: u32,
    key: String,
    #[serde(flatten)]
    action: Action,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Action {
    Trust,
    Status,
    Diff { file: String },
    Commit { message: String, files: Vec<String> },
    Sync,
}

fn valid_file(path: &str) -> bool {
    !path.is_empty()
        && !path.contains(['\u{fffd}', '\0'])
        && Path::new(path)
            .components()
            .all(|part| matches!(part, Component::Normal(_)))
}

fn report(root: &Path) -> Result<Value, String> {
    let status = git::status(root)?;
    Ok(
        json!({"branch":status.branch,"ahead":status.ahead,"behind":status.behind,"files":status.files}),
    )
}

fn perform(project: &Project, action: Action) -> Result<Value, String> {
    let root = &project.root;
    if !command::is_installed() {
        return Err(t!(L10N, "rover-vcs-no-git"));
    }
    match action {
        Action::Trust | Action::Status => {}
        Action::Diff { file } => {
            if !valid_file(&file) {
                return Err(t!(L10N, "rover-files-invalid-source"));
            }
            let diff = git::diff(root, Some(file))?;
            let end = diff.floor_char_boundary(512 * 1024);
            return Ok(json!({"text":&diff[..end],"truncated":end<diff.len()}));
        }
        Action::Commit { message, files } => {
            if message.trim().is_empty() {
                return Err(t!(L10N, "rover-vcs-message-required"));
            }
            let status = git::status(root)?;
            if files.is_empty()
                || files
                    .iter()
                    .any(|file| !valid_file(file) || !status.files.contains_key(file))
            {
                return Err(t!(L10N, "rover-files-invalid-source"));
            }
            if status
                .files
                .values()
                .any(|status| *status == VcsFileStatus::Conflicted)
            {
                return Err("rover-project-conflicts".into());
            }
            if files.len() != status.files.len()
                && ["MERGE_HEAD", "CHERRY_PICK_HEAD"].iter().any(|head| {
                    command::run_text_with_codes(
                        root,
                        command::reading(&["rev-parse", "--quiet", "--verify", head]),
                        &[0],
                    )
                    .is_ok()
                })
            {
                return Err("rover-project-merge".into());
            }
            git::save(root, message.trim(), &files)?;
        }
        Action::Sync => git::sync(root)?,
    }
    report(root)
}

pub(super) fn worker(out: Sender) -> impl FnMut(&str, &str, &File) -> bool {
    let mut trusted = None::<String>;
    let busy = Rc::new(Cell::new(false));
    move |topic, json, folder| {
        if topic == "rover.vcs.end" || topic == "visit" {
            trusted = None;
            return topic != "visit";
        }
        if topic != "rover.vcs" {
            return false;
        }
        let Ok(request) = serde_json::from_str::<Request>(json) else {
            return true;
        };
        let id = request.id;
        let reject = |message: &str| out.send("rover.vcs", &json!({"id":id,"error":message}));
        if busy.get() {
            reject("rover-project-busy");
            return true;
        }
        let Some(project) = discover(folder).filter(|p| p.key == request.key) else {
            reject("rover-project-changed");
            return true;
        };
        if matches!(request.action, Action::Trust) {
            trusted = Some(project.key.clone());
        }
        if trusted.as_ref() != Some(&project.key) {
            reject("rover-project-changed");
            return true;
        }
        let busy = busy.clone();
        busy.set(true);
        let out = out.clone();
        glib::MainContext::ref_thread_default().spawn_local(async move {
            let result = gio::spawn_blocking(move || perform(&project, request.action))
                .await
                .expect("repository worker");
            busy.set(false);
            let reply = match result {
                Ok(value) => json!({"id":id,"value":value}),
                Err(error) => json!({"id":id,"error":error}),
            };
            out.send("rover.vcs", &reply);
        });
        true
    }
}
