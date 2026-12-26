use std::fs::{self, File};
use std::io;
use std::os::fd::AsFd;
use std::os::unix::fs::MetadataExt;

/// Whether a command's input can hold anything. An empty file counts, since its owner can still
/// write to it.
pub fn gives(stdin: impl AsFd) -> io::Result<bool> {
    let input = File::from(stdin.as_fd().try_clone_to_owned()?).metadata()?;
    let null = fs::metadata("/dev/null")?;
    Ok(input.rdev() != null.rdev() || input.file_type() != null.file_type())
}
