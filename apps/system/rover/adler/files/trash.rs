use std::fs::{self, DirBuilder, OpenOptions};
use std::io::Write;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use gio::prelude::*;
use gio::{Cancellable, File, FileCopyFlags, glib};

use super::{COPY, Failure, LINK, Result};

pub(super) fn put(file: &File, cancel: &Cancellable) -> Result<Option<PathBuf>> {
    let Some(path) = file.path() else {
        file.trash(Some(cancel))?;
        return Ok(None);
    };
    let trash = glib::user_data_dir().join("Trash");
    if path.starts_with(&trash) || trash.starts_with(&path) {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    let name = path
        .file_name()
        .ok_or(Failure::Message("rover-files-invalid-source"))?;
    let files = trash.join("files");
    let info = trash.join("info");
    for dir in [&files, &info] {
        DirBuilder::new().mode(0o700).recursive(true).create(dir)?;
    }
    if fs::symlink_metadata(&path)?.dev() != fs::metadata(&files)?.dev() {
        file.trash(Some(cancel))?;
        return Ok(None);
    }
    let encoded = file.uri();
    let original = encoded
        .strip_prefix("file://")
        .ok_or(Failure::Message("rover-files-invalid-source"))?;
    let date = glib::DateTime::now_local()
        .and_then(|d| d.format("%Y-%m-%dT%H:%M:%S"))
        .expect("local time");
    let contents = format!("[Trash Info]\nPath={original}\nDeletionDate={date}\n");
    let mut number = 0;
    loop {
        cancel.set_error_if_cancelled()?;
        number += 1;
        let mut unique = name.to_os_string();
        if number > 1 {
            unique.push(format!(".{number}"));
        }
        let target = File::for_path(files.join(&unique));
        unique.push(".trashinfo");
        let metadata = info.join(unique);
        let mut handle = match OpenOptions::new()
            .mode(0o600)
            .write(true)
            .create_new(true)
            .open(&metadata)
        {
            Ok(handle) => handle,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error.into()),
        };
        if let Err(error) = handle.write_all(contents.as_bytes()) {
            fs::remove_file(&metadata)?;
            return Err(error.into());
        }
        let flags = COPY | FileCopyFlags::NO_FALLBACK_FOR_MOVE;
        match file.move_(&target, flags, Some(cancel), None) {
            Ok(()) => return Ok(target.path()),
            Err(error) => {
                fs::remove_file(&metadata)?;
                if !error.matches(gio::IOErrorEnum::Exists) {
                    return Err(error.into());
                }
            }
        }
    }
}

pub(super) fn restore(
    file: &File,
    expected: Option<&Path>,
    cancel: &Cancellable,
) -> Result<PathBuf> {
    if !file.has_parent(Some(&File::for_uri("trash:///"))) {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    let original = file
        .query_info("trash::orig-path", LINK, Some(cancel))?
        .attribute_byte_string("trash::orig-path")
        .ok_or(Failure::Message("rover-files-invalid-source"))?;
    let path = Path::new(std::ffi::OsStr::from_bytes(original.as_bytes()));
    if expected.is_some_and(|target| target != path) {
        return Err(Failure::Message("rover-history-changed"));
    }
    if !path.is_absolute() {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    file.move_(&File::for_path(path), COPY, Some(cancel), None)?;
    Ok(path.to_owned())
}
