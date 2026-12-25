use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt, lchown, symlink};
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result};
use rustix::fs::{
    AtFlags, CWD, Timespec, Timestamps, XattrFlags, ioctl_ficlone, lsetxattr, utimensat,
};

use super::selinux;
use super::stage::{Content, Entry, Kind, Tree, inside, labels};
use luft_command::run;

const SPECIAL: &str = r".^$?*+|[](){}\";
const PRIVATE_FILE: u32 = 0o600;
const PRIVATE_FOLDER: u32 = 0o700;

fn make(entry: &Entry, at: &Path) -> Result<()> {
    match &entry.kind {
        Kind::Folder => fs::DirBuilder::new().mode(PRIVATE_FOLDER).create(at)?,
        Kind::Link(target) => symlink(target, at)?,
        Kind::File(content) => {
            let mut file = OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(PRIVATE_FILE)
                .open(at)?;
            match content {
                Content::Layer(from) => ioctl_ficlone(&file, File::open(from)?)?,
                Content::Text(text) => file.write_all(text.as_bytes())?,
            }
        }
    }
    Ok(())
}

/// The owner comes before the mode and the capabilities, which a new owner takes away.
fn dress(entry: &Entry, at: &Path) -> Result<()> {
    lchown(at, Some(entry.uid), Some(entry.gid))?;
    if !matches!(entry.kind, Kind::Link(_)) {
        fs::set_permissions(at, fs::Permissions::from_mode(entry.mode & 0o7777))?;
    }
    for (name, value) in &entry.attributes {
        lsetxattr(at, name, value, XattrFlags::empty())?;
    }
    let time = Timespec {
        tv_sec: entry.modified.0,
        tv_nsec: entry.modified.1,
    };
    let times = Timestamps {
        last_access: time,
        last_modification: time,
    };
    utimensat(CWD, at, &times, AtFlags::SYMLINK_NOFOLLOW)?;
    Ok(())
}

/// Writes `tree` out into the new folder `stage`, its files as clones of those in the build
/// root's layers. Folders are finished last, since filling them changes their time.
fn write_out(tree: &Tree, stage: &Path) -> Result<()> {
    let context = |path: &Path| format!("Staging {}", path.display());
    for (path, entry) in tree.entries() {
        let at = inside(stage, path);
        make(entry, &at).with_context(|| context(path))?;
        if entry.kind != Kind::Folder {
            dress(entry, &at).with_context(|| context(path))?;
        }
    }
    for (path, entry) in tree.entries().rev() {
        if entry.kind == Kind::Folder {
            dress(entry, &inside(stage, path)).with_context(|| context(path))?;
        }
    }
    Ok(())
}

/// A pattern of a policy's file contexts that only matches `path`.
fn pattern(path: &Path) -> String {
    let mut pattern = String::new();
    for character in path.to_string_lossy().chars() {
        if character.is_whitespace() {
            pattern.push_str("[[:space:]]");
            continue;
        }
        if SPECIAL.contains(character) {
            pattern.push('\\');
        }
        pattern.push(character);
    }
    pattern
}

/// Makes the image of `tree` with the labels the policy in `root` gives its files. They may
/// have types the running policy doesn't, which it lets nobody put on a file, so they reach
/// the image as a list beside `stage`.
pub fn image(tree: &Tree, root: &Path, stage: &Path, at: &Path) -> Result<()> {
    write_out(tree, stage)?;
    let labels = labels(tree, &root.join(selinux::FILE_CONTEXTS))?;
    let contexts = stage.with_extension("contexts");
    let lines: String = tree
        .entries()
        .zip(labels)
        .map(|((path, _), label)| format!("{} {label}\n", pattern(path)))
        .collect();
    fs::write(&contexts, lines)?;
    run(Command::new("mkfs.erofs")
        .args(["--quiet", "-zlz4hc"])
        .arg(format!("--file-contexts={}", contexts.display()))
        .arg(at)
        .arg(stage))
    .context("Making the extension image")?;
    File::open(at)?
        .sync_all()
        .context("Writing the extension image to the drive")
}
