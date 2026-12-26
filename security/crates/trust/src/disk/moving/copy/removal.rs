use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use super::deep::Deep;
use super::{Progress, REMOVED, file};

fn delete(child: &Path) -> Result<()> {
    match fs::remove_file(child) {
        Err(error) if error.kind() == ErrorKind::PermissionDenied => {
            file::unlock(child)?;
            fs::remove_file(child)
        }
        removed => removed,
    }
    .with_context(|| format!("{} couldn't be deleted", child.display()))
}

fn children(folder: &Path) -> Result<Vec<(PathBuf, bool)>> {
    fs::read_dir(folder)?
        .map(|entry| {
            let entry = entry?;
            Ok((entry.path(), entry.file_type()?.is_dir()))
        })
        .collect()
}

/// Deletes everything in a folder, also what's locked against changes.
pub fn empty(tree: &Path, progress: &Progress) -> Result<()> {
    let deep = Deep::default();
    let reached = deep.reach(tree.to_owned())?;
    file::open_dir(&reached)?;
    for (child, folder) in children(&reached)? {
        if folder {
            remove(&child, progress)?;
        } else {
            delete(&child)?;
        }
        progress.add(REMOVED);
    }
    Ok(())
}

/// Deletes a tree, also what's locked against changes in it.
pub fn remove(tree: &Path, progress: &Progress) -> Result<()> {
    empty(tree, progress)?;
    fs::remove_dir(tree).with_context(|| format!("{} couldn't be deleted", tree.display()))
}
