use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use anyhow::Result;
use luft_extents::Moving;
use luft_migration::startup::EARLIER;

use super::{download, people::HOMES, sign_in::ROOT};

pub(super) const GIGABYTE: u64 = 1_000_000_000;

/// What a file or folder takes up, without what's also kept under another name.
fn size(path: &Path) -> Result<u64> {
    let info = match path.symlink_metadata() {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(0),
        info => info?,
    };
    if !info.is_dir() {
        return Ok(if info.nlink() == 1 {
            info.blocks() * 512
        } else {
            0
        });
    }
    let mut total = 0;
    for entry in fs::read_dir(path)? {
        total += size(&entry?.path())?;
    }
    Ok(total)
}

/// Measures the homes of `people`, counting on what the upgrade deletes before it moves them.
/// After the restart nobody could free any more.
pub(super) fn measure<'a>(people: impl Iterator<Item = &'a String>) -> Result<Moving> {
    let root = Path::new(ROOT);
    let homes: Vec<_> = people.map(|name| root.join(HOMES).join(name)).collect();
    let mut returning = size(&root.join("public.img"))? + download::held(root)?;
    for name in EARLIER {
        returning += size(&root.join(name))?;
    }
    Ok(Moving::measure(&homes, returning)?)
}
