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
    accessed: Option<String>,
    dimensions: Option<(u32, u32)>,
    allowed: Option<bool>,
}

fn inspect(file: &File, preview: bool, formatted: bool) -> Result<Metadata, glib::Error> {
    let info = file.query_info(
        "standard::type,standard::symlink-target,owner::user,owner::group,unix::mode,time::created,time::modified,time::access,standard::fast-content-type",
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
        text::read(file, formatted, false)?
    } else {
        None
    };
    let local = file
        .path()
        .filter(|path| !rover_lib::vaults::inside_locked(path));
    let identity = local
        .as_deref()
        .and_then(|path| std::fs::symlink_metadata(path).ok())
        .and_then(|meta| identity(&meta));
    let regular = local
        .as_deref()
        .filter(|_| !preview && info.file_type() == FileType::Regular);
    let dimensions = regular
        .filter(|_| {
            info.attribute_string("standard::fast-content-type")
                .is_some_and(|s| s.starts_with("image/"))
        })
        .and_then(|path| image::image_dimensions(path).ok());
    let allowed = regular
        .filter(|_| identity.is_some())
        .and_then(|path| path.to_str())
        .and_then(rover_lib::program_allowed);
    Ok(Metadata {
        location: file.parse_name().into(),
        identity,
        accessed: date("time::access"),
        dimensions,
        allowed,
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
    let Ok((uri, preview, formatted)) = serde_json::from_str::<(String, bool, bool)>(json) else {
        return;
    };
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let file = File::for_uri(&uri);
        let result = gio::spawn_blocking(move || inspect(&file, preview, formatted))
            .await
            .expect("file metadata worker");
        let (metadata, error) = match result {
            Ok(metadata) => (Some(metadata), None),
            Err(error) => (None, Some(error.message().to_owned())),
        };
        out.send(
            if formatted {
                "rover.formatted"
            } else {
                "rover.metadata"
            },
            &(uri, preview, metadata, error),
        );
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
    let (_fd, pinned, metadata) = pinned(file, expected)?;
    if mode > 0o777 {
        return Err(std::io::ErrorKind::PermissionDenied.into());
    }
    use std::os::unix::fs::PermissionsExt;
    let previous = metadata.permissions().mode() & 0o777;
    std::fs::set_permissions(&pinned, std::fs::Permissions::from_mode(mode))?;
    let next = identity(&std::fs::metadata(pinned)?).ok_or(std::io::ErrorKind::PermissionDenied)?;
    Ok((next, previous))
}

fn pinned(
    file: &File,
    expected: &str,
) -> std::io::Result<(std::os::fd::OwnedFd, String, std::fs::Metadata)> {
    use rustix::fs::{Mode, OFlags, open};
    use std::os::fd::AsRawFd;
    let path = file.path().ok_or(std::io::ErrorKind::InvalidInput)?;
    let fd = open(
        &path,
        OFlags::PATH | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )?;
    let pinned = format!("/proc/self/fd/{}", fd.as_raw_fd());
    let metadata = std::fs::metadata(&pinned)?;
    if identity(&metadata).as_deref() != Some(expected) {
        return Err(std::io::ErrorKind::PermissionDenied.into());
    }
    Ok((fd, pinned, metadata))
}

pub(super) fn program(out: &Sender, json: &str, folder: &File) {
    let Ok((uri, expected, enabled)) = serde_json::from_str::<(String, String, bool)>(json) else {
        return;
    };
    let file = File::for_uri(&uri);
    if file.parent().as_ref() != Some(folder)
        || file
            .path()
            .is_none_or(|p| rover_lib::vaults::inside_locked(&p))
    {
        return;
    }
    let out = out.clone();
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let result = gio::spawn_blocking(move || {
            let (_fd, name, _) = pinned(&file, &expected).map_err(|e| e.to_string())?;
            let current = rover_lib::program_allowed(&name).ok_or_else(|| {
                std::io::Error::from(std::io::ErrorKind::InvalidInput).to_string()
            })?;
            if current != enabled {
                rover_lib::set_program_allowed(&name, enabled)?;
            }
            inspect(&file, false, false).map_err(|e| e.to_string())
        })
        .await
        .expect("program preferences worker");
        match result {
            Ok(info) => out.send("rover.metadata", &(uri, false, info, None::<String>)),
            Err(error) => out.send("rover.locationError", &[error]),
        }
    });
}

struct Measuring(rover_lib::Measurements, u64);
impl Drop for Measuring {
    fn drop(&mut self) {
        self.0.cancel(self.1);
    }
}

pub(super) fn measurements(out: Sender) -> impl FnMut(&str) {
    let mut active = None::<Measuring>;
    move |json| {
        active.take();
        let Ok((token, uris)) = serde_json::from_str::<(u64, Vec<String>)>(json) else {
            return;
        };
        let paths = uris
            .iter()
            .map(|uri| {
                File::for_uri(uri)
                    .path()?
                    .into_os_string()
                    .into_string()
                    .ok()
            })
            .collect::<Option<Vec<_>>>();
        let Some(paths) = paths.filter(|paths| !paths.is_empty()) else {
            return;
        };
        let sender = out.clone();
        let worker = rover_lib::Measurements::observed(move |data| {
            sender.send("rover.measurement", &(token, data))
        });
        let id = worker.start(paths);
        active.replace(Measuring(worker, id));
    }
}

pub(super) fn usage(out: Sender, json: &str) {
    let Ok(uri) = serde_json::from_str::<String>(json) else {
        return;
    };
    let Some(path) = File::for_uri(&uri).path() else {
        return;
    };
    gio::spawn_blocking(move || {
        let space = path
            .to_str()
            .and_then(rover_lib::drive_usage)
            .map(|stats| stats.map(|value| String::from(glib::format_size(value))));
        out.send(
            "rover.usage",
            &(uri, String::from(glib::filename_display_name(&path)), space),
        );
    });
}
