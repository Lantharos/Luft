use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use gio::prelude::*;
use gio::{Cancellable, File};

use super::{COPY, Failure, LINK, Result};

pub(super) fn put(file: &File, cancel: &Cancellable) -> Result<Option<rover_lib::Trashed>> {
    let Some(path) = file.path().filter(|_| file.is_native()) else {
        file.trash(Some(cancel))?;
        return Ok(None);
    };
    cancel.set_error_if_cancelled()?;
    rover_lib::trash_item(&path)
        .map(Some)
        .map_err(Failure::Transfer)
}

pub(super) fn restore(file: &File, cancel: &Cancellable) -> Result<PathBuf> {
    if !file.has_parent(Some(&File::for_uri("trash:///"))) {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    let original = file
        .query_info("trash::orig-path", LINK, Some(cancel))?
        .attribute_byte_string("trash::orig-path")
        .ok_or(Failure::Message("rover-files-invalid-source"))?;
    let path = Path::new(std::ffi::OsStr::from_bytes(original.as_bytes()));
    if !path.is_absolute() {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    file.move_(&File::for_path(path), COPY, Some(cancel), None)?;
    Ok(path.to_owned())
}
