use gio::prelude::*;
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib};
use serde::Serialize;

use super::preview::text::{self, Text};
use crate::Sender;

#[derive(Serialize)]
struct Metadata {
    location: String,
    identity: Option<String>,
    owner: Option<String>,
    group: Option<String>,
    mode: Option<String>,
    target: Option<String>,
    created: Option<String>,
    modified: Option<String>,
    text: Option<Text>,
}

fn inspect(file: &File, preview: bool, markdown: bool) -> Result<Metadata, glib::Error> {
    let info = file.query_info(
        "standard::type,standard::symlink-target,owner::user,owner::group,unix::mode,time::created,time::modified",
        FileQueryInfoFlags::NOFOLLOW_SYMLINKS,
        Cancellable::NONE,
    )?;
    let date = |attribute| {
        if !info.has_attribute(attribute) {
            return None;
        }
        glib::DateTime::from_unix_local(info.attribute_uint64(attribute) as i64)
            .and_then(|time| time.format("%x %X"))
            .ok()
            .map(String::from)
    };
    let text = if preview && info.file_type() == FileType::Regular {
        text::read(file, markdown, false)?
    } else {
        None
    };
    Ok(Metadata {
        location: file.parse_name().into(),
        identity: file
            .path()
            .and_then(|path| std::fs::symlink_metadata(path).ok())
            .and_then(|meta| identity(&meta)),
        owner: info.attribute_string("owner::user").map(String::from),
        group: info.attribute_string("owner::group").map(String::from),
        mode: info
            .has_attribute("unix::mode")
            .then(|| format!("{:04o}", info.attribute_uint32("unix::mode") & 0o7777)),
        target: info
            .has_attribute("standard::symlink-target")
            .then(|| info.symlink_target())
            .flatten()
            .map(|path| glib::filename_display_name(path).into()),
        created: date("time::created"),
        modified: date("time::modified"),
        text,
    })
}

pub(super) fn request(out: Sender, json: &str) {
    let Ok((uri, preview, markdown)) = serde_json::from_str::<(String, bool, bool)>(json) else {
        return;
    };
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let file = File::for_uri(&uri);
        let result = gio::spawn_blocking(move || inspect(&file, preview, markdown))
            .await
            .expect("file metadata worker");
        let (metadata, error) = match result {
            Ok(metadata) => (Some(metadata), None),
            Err(error) => (None, Some(error.message().to_owned())),
        };
        out.send("rover.metadata", &(uri, preview, metadata, error));
    });
}

fn identity(meta: &std::fs::Metadata) -> Option<String> {
    use std::os::unix::fs::MetadataExt;
    (meta.uid() == rustix::process::geteuid().as_raw()
        && (meta.is_file() || meta.is_dir())
        && meta.mode() & 0o7000 == 0)
        .then(|| format!("{}:{}:{}", meta.dev(), meta.ino(), meta.mode()))
}

pub(super) fn permissions(
    file: &File,
    expected: &str,
    mode: u32,
) -> std::io::Result<(String, u32)> {
    use rustix::fs::{Mode, OFlags, open};
    use std::os::{fd::AsRawFd, unix::fs::PermissionsExt};
    let path = file.path().ok_or(std::io::ErrorKind::InvalidInput)?;
    let fd = open(
        &path,
        OFlags::PATH | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )?;
    let pinned = format!("/proc/self/fd/{}", fd.as_raw_fd());
    let metadata = std::fs::metadata(&pinned)?;
    if mode > 0o777 || identity(&metadata).as_deref() != Some(expected) {
        return Err(std::io::ErrorKind::PermissionDenied.into());
    }
    let previous = metadata.permissions().mode() & 0o777;
    std::fs::set_permissions(&pinned, std::fs::Permissions::from_mode(mode))?;
    let next = identity(&std::fs::metadata(pinned)?).ok_or(std::io::ErrorKind::PermissionDenied)?;
    Ok((next, previous))
}
