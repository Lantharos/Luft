use std::fs;
use std::io::{self, ErrorKind};
use std::os::fd::{AsRawFd, OwnedFd};
use std::os::unix::fs::{MetadataExt, PermissionsExt};

use adler::{State, Type, command};
use gio::prelude::*;
use gio::{Cancellable, File, FileQueryInfoFlags, FileType, glib};
use luft_i18n::t;
use rover_lib::vaults;
use rustix::fs::{Mode, OFlags, open};
use serde::Serialize;

use crate::apps::rover::L10N;
use crate::apps::rover::backend::folder::Folders;
use crate::apps::rover::backend::preview::text::{self, Text};

const ATTRIBUTES: &str = "standard::type,standard::symlink-target,owner::user,owner::group,unix::mode,time::created,time::modified,time::access,standard::fast-content-type";

/// What is known about a file beyond what a folder shows of it.
#[derive(Serialize, Type)]
pub struct Metadata {
    location: String,
    /// Which file it is exactly, for changing what people may do with this one and no other.
    /// Missing when nobody can change that here.
    identity: Option<String>,
    owner: Option<String>,
    group: Option<String>,
    mode: Option<u32>,
    /// Where a link leads.
    target: Option<String>,
    created: Option<u64>,
    modified: Option<u64>,
    text: Option<Text>,
    opened: Option<u64>,
    dimensions: Option<(u32, u32)>,
    /// Whether a program may run. Missing for other files.
    allowed: Option<bool>,
}

pub fn read(file: &File, preview: bool, formatted: bool) -> Result<Metadata, String> {
    let info = file
        .query_info(
            ATTRIBUTES,
            FileQueryInfoFlags::NOFOLLOW_SYMLINKS,
            Cancellable::NONE,
        )
        .map_err(|error| error.message().to_owned())?;
    let time = |attribute| {
        info.has_attribute(attribute)
            .then(|| info.attribute_uint64(attribute))
    };
    let regular = info.file_type() == FileType::Regular;
    let text = if preview && regular {
        text::read(file, formatted, false).map_err(|error| error.message().to_owned())?
    } else {
        None
    };
    let local = file.path().filter(|path| !vaults::inside_locked(path));
    let identity = local
        .as_deref()
        .and_then(|path| fs::symlink_metadata(path).ok())
        .and_then(|meta| identity(&meta));
    let inspected = local.as_deref().filter(|_| !preview && regular);
    let dimensions = inspected
        .filter(|_| {
            info.attribute_string("standard::fast-content-type")
                .is_some_and(|kind| kind.starts_with("image/"))
        })
        .and_then(|path| image::image_dimensions(path).ok());
    let allowed = inspected
        .filter(|_| identity.is_some())
        .and_then(|path| path.to_str())
        .and_then(rover_lib::program_allowed);
    Ok(Metadata {
        location: file.parse_name().into(),
        identity,
        opened: time("time::access"),
        dimensions,
        allowed,
        owner: info.attribute_string("owner::user").map(String::from),
        group: info.attribute_string("owner::group").map(String::from),
        mode: info
            .has_attribute("unix::mode")
            .then(|| info.attribute_uint32("unix::mode") & 0o777),
        target: info
            .has_attribute("standard::symlink-target")
            .then(|| info.symlink_target())
            .flatten()
            .map(|path| glib::filename_display_name(path).into()),
        created: time("time::created"),
        modified: time("time::modified"),
        text,
    })
}

/// Looks closely at a file. A preview has what is written in it, with its formatting if wanted.
#[command]
pub async fn inspect(uri: String, preview: bool, formatted: bool) -> Result<Metadata, String> {
    adler::blocking(move || read(&File::for_uri(&uri), preview, formatted)).await
}

/// Lets a program run, or keeps it from running.
#[command]
pub async fn allow_program(
    folders: State<Folders>,
    uri: String,
    identity: String,
    allowed: bool,
) -> Result<Metadata, String> {
    let file = File::for_uri(&uri);
    let known = file.has_prefix(&folders.current())
        && file
            .path()
            .is_some_and(|path| !vaults::inside_locked(&path));
    if !known {
        return Err(t!(L10N, "rover-files-invalid-source"));
    }
    adler::blocking(move || {
        let (_held, name, _) = pinned(&file, &identity).map_err(|error| error.to_string())?;
        let current = rover_lib::program_allowed(&name)
            .ok_or_else(|| io::Error::from(ErrorKind::InvalidInput).to_string())?;
        if current != allowed {
            rover_lib::set_program_allowed(&name, allowed)?;
        }
        read(&file, false, false)
    })
    .await
}

fn identity(meta: &fs::Metadata) -> Option<String> {
    (meta.uid() == rustix::process::geteuid().as_raw()
        && (meta.is_file() || meta.is_dir())
        && meta.mode() & 0o7000 == 0)
        .then(|| format!("{}:{}:{}", meta.dev(), meta.ino(), meta.mode()))
}

/// Changes what people may do with a file, and gives its identity since then and what they could do
/// before.
pub fn permissions(file: &File, expected: &str, mode: u32) -> io::Result<(String, u32)> {
    let (_held, pinned, metadata) = pinned(file, expected)?;
    if mode > 0o777 {
        return Err(ErrorKind::PermissionDenied.into());
    }
    let previous = metadata.permissions().mode() & 0o777;
    fs::set_permissions(&pinned, fs::Permissions::from_mode(mode))?;
    let next = identity(&fs::metadata(pinned)?).ok_or(ErrorKind::PermissionDenied)?;
    Ok((next, previous))
}

/// Holds on to a file that is still the expected one, and gives a path to it that stays right when
/// another takes its place.
fn pinned(file: &File, expected: &str) -> io::Result<(OwnedFd, String, fs::Metadata)> {
    let path = file.path().ok_or(ErrorKind::InvalidInput)?;
    let held = open(
        &path,
        OFlags::PATH | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )?;
    let pinned = format!("/proc/self/fd/{}", held.as_raw_fd());
    let metadata = fs::metadata(&pinned)?;
    if identity(&metadata).as_deref() != Some(expected) {
        return Err(ErrorKind::PermissionDenied.into());
    }
    Ok((held, pinned, metadata))
}
