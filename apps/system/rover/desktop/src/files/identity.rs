use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

/// Which item a path stands for, the same however it's reached.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub(crate) struct Identity(u64, u64);

pub(crate) fn of_item(path: &Path) -> Option<Identity> {
    fs::symlink_metadata(path)
        .ok()
        .map(|metadata| Identity(metadata.dev(), metadata.ino()))
}

pub(crate) fn of_folder(path: &Path) -> Option<Identity> {
    fs::metadata(path)
        .ok()
        .map(|metadata| Identity(metadata.dev(), metadata.ino()))
}

/// The folder and every folder it's in.
pub(crate) fn around(folder: &Path) -> HashSet<Identity> {
    let real = fs::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf());
    real.ancestors().filter_map(of_item).collect()
}
