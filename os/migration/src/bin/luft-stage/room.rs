use std::io::ErrorKind;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use anyhow::Result;

use super::sign_in::ROOT;

const GIGABYTE: u64 = 1_000_000_000;

/// How many gigabytes to free before `people` fit into encrypted homes, once the drive has given
/// up `leaving` bytes. After the restart nobody could free any.
pub(super) fn missing<'a>(people: impl Iterator<Item = &'a String>, leaving: u64) -> Result<u64> {
    let root = Path::new(ROOT);
    let homes: Vec<_> = people
        .map(|name| root.join("state/os/default/var/home").join(name))
        .collect();
    let staged = match root.join("public.img").symlink_metadata() {
        Ok(image) => image.blocks() * 512,
        Err(error) if error.kind() == ErrorKind::NotFound => 0,
        Err(error) => return Err(error.into()),
    };
    Ok(luft_extents::missing(&homes, leaving, staged)?.div_ceil(GIGABYTE))
}
