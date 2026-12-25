use std::ffi::OsStr;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use crate::encryption::files::SUFFIX;

pub fn name_of(path: &Path) -> String {
    path.file_name()
        .map_or_else(|| path.to_string_lossy(), |name| name.to_string_lossy())
        .into_owned()
}

pub fn first_name(paths: &[impl AsRef<Path>]) -> String {
    paths
        .first()
        .map(|path| name_of(path.as_ref()))
        .unwrap_or_default()
}

/// Where a file name's ending starts, with endings that belong together kept
/// whole, as in `.tar.gz` and `.jpg.age`.
pub fn ending_at(name: &OsStr) -> usize {
    let name = name.as_bytes();
    let last_dot = |end: usize| {
        name[..end]
            .iter()
            .rposition(|byte| *byte == b'.')
            .filter(|at| *at > 0)
            .unwrap_or(end)
    };
    let mut at = last_dot(name.len());
    if name[at..].strip_prefix(b".") == Some(SUFFIX.as_bytes()) {
        at = last_dot(at);
    }
    let before = last_dot(at);
    if name[before..at].eq_ignore_ascii_case(b".tar") {
        before
    } else {
        at
    }
}
