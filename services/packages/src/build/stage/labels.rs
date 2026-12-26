use std::collections::{BTreeMap, HashMap};
use std::ffi::OsStr;
use std::path::Path;
use std::process::Command;
use std::thread;

use anyhow::{Context, Result, anyhow, bail};

use super::tree::{Kind, Tree};
use luft_command::text;

const AT_ONCE: usize = 2048;
const NONE: &str = "<<none>>";

/// What `matchpathcon` calls the kind of a path, which a policy's rules can depend on.
fn kind(kind: &Kind) -> &'static str {
    match kind {
        Kind::Folder => "dir",
        Kind::File(_) => "file",
        Kind::Link(_) => "lnk_file",
    }
}

fn look_up(contexts: &Path, kind: &str, paths: &[&OsStr]) -> Result<Vec<String>> {
    let answer = text(
        Command::new("matchpathcon")
            .args(["-n", "-N", "-m", kind, "-f"])
            .arg(contexts)
            .arg("--")
            .args(paths),
    )
    .context("Reading the security policy's labels")?;
    let labels: Vec<String> = answer.lines().map(str::to_owned).collect();
    if labels.len() != paths.len() {
        bail!(
            "The security policy labels {} of {} files",
            labels.len(),
            paths.len()
        );
    }
    Ok(labels)
}

/// Gives what the policy names no label for the one of its folder.
fn inherit(tree: &Tree, labels: &mut [String]) {
    if !labels.iter().any(|label| label == NONE) {
        return;
    }
    let mut folders: HashMap<&Path, usize> = HashMap::new();
    for (index, (path, entry)) in tree.entries().enumerate() {
        if labels[index] == NONE
            && let Some(folder) = path.parent().and_then(|parent| folders.get(parent))
        {
            labels[index] = labels[*folder].clone();
        }
        if entry.kind == Kind::Folder {
            folders.insert(path, index);
        }
    }
}

/// The label the policy in `contexts` gives every path of `tree`, in its order. The policy may
/// have types the running one doesn't, so nothing here asks the kernel. What it gives none
/// gets its folder's.
pub fn labels(tree: &Tree, contexts: &Path) -> Result<Vec<String>> {
    let mut kinds: BTreeMap<&str, Vec<(usize, &OsStr)>> = BTreeMap::new();
    for (index, (path, entry)) in tree.entries().enumerate() {
        kinds
            .entry(kind(&entry.kind))
            .or_default()
            .push((index, path.as_os_str()));
    }
    let mut found = vec![String::new(); tree.entries().count()];
    thread::scope(|scope| {
        let asked: Vec<_> = kinds
            .iter()
            .flat_map(|(kind, paths)| paths.chunks(AT_ONCE).map(move |chunk| (*kind, chunk)))
            .map(|(kind, chunk)| {
                let paths: Vec<&OsStr> = chunk.iter().map(|(_, path)| *path).collect();
                (chunk, scope.spawn(move || look_up(contexts, kind, &paths)))
            })
            .collect();
        for (chunk, answer) in asked {
            let labels = answer
                .join()
                .map_err(|_| anyhow!("Reading the security policy's labels stopped"))??;
            for ((index, _), label) in chunk.iter().zip(labels) {
                found[*index] = label;
            }
        }
        anyhow::Ok(())
    })?;
    inherit(tree, &mut found);
    Ok(found)
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::super::Layout;
    use super::*;

    #[test]
    fn what_the_policy_names_no_label_gets_the_one_of_its_folder() {
        let layout = Layout {
            lower: Path::new("/nothing"),
            root: Path::new("/nothing"),
            layers: &[] as &[PathBuf],
            files: HashMap::new(),
        };
        let mut tree = Tree::of(&layout).unwrap();
        tree.write(Path::new("/opt/odd/a/file"), String::new())
            .unwrap();
        let mut found = ["root_t", "usr_t", "odd_t", NONE, NONE].map(str::to_owned);
        inherit(&tree, &mut found);
        assert_eq!(found, ["root_t", "usr_t", "odd_t", "odd_t", "odd_t"]);
    }
}
