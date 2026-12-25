use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use chrono::{Local, NaiveDateTime};
use luft_i18n::t;
use percent_encoding::percent_decode_str;
use serde::Serialize;
use specta::Type;

use crate::files::identity;
use crate::files::text::name_of;
use crate::l10n::L10N;
use crate::locations::drives::{self, MountEntry};

const REMOTE_PATIENCE: Duration = Duration::from_secs(2);

#[derive(Debug, Serialize, Clone, Type)]
pub struct TrashLocation {
    pub name: String,
    pub path: String,
}

pub(crate) fn trash_locations() -> Result<Vec<TrashLocation>, String> {
    let home = home_trash()?;
    let mut seen = HashSet::from([identity::of_folder(&home)]);
    let mut locations = vec![TrashLocation {
        name: "Home".to_string(),
        path: home.to_string_lossy().into_owned(),
    }];
    let found: Vec<(PathBuf, PathBuf)> = trashes_on_mounts()
        .into_iter()
        .filter(|(_, trash)| seen.insert(identity::of_folder(trash)))
        .collect();
    if found.is_empty() {
        return Ok(locations);
    }
    let drives = drives::list_drives();
    locations.extend(found.into_iter().map(|(mount, trash)| {
        let drive = drives
            .iter()
            .find(|drive| Path::new(&drive.mount_point) == mount);
        TrashLocation {
            name: drive.map_or_else(|| name_of(&mount), |drive| drive.name.clone()),
            path: trash.to_string_lossy().into_owned(),
        }
    }));
    Ok(locations)
}

/// This person's trash on every mounted filesystem, next to where it's mounted.
/// A server that doesn't answer in time is left out rather than waited for.
fn trashes_on_mounts() -> Vec<(PathBuf, PathBuf)> {
    let (remote, local): (Vec<MountEntry>, Vec<MountEntry>) = drives::mount_table()
        .into_iter()
        .filter(|mount| !mount.is_virtual())
        .partition(MountEntry::is_remote);
    let (found, finds) = mpsc::channel();
    for mount in remote {
        let found = found.clone();
        thread::spawn(move || found.send(trashes_at(mount.mount_point)));
    }
    drop(found);
    let mut trashes: Vec<_> = local
        .into_iter()
        .flat_map(|mount| trashes_at(mount.mount_point))
        .collect();
    let deadline = Instant::now() + REMOTE_PATIENCE;
    while let Ok(more) = finds.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
        trashes.extend(more);
    }
    trashes
}

fn trashes_at(mount: PathBuf) -> Vec<(PathBuf, PathBuf)> {
    let uid = current_uid();
    let shared = mount.join(".Trash");
    [
        is_sticky_dir(&shared).then(|| shared.join(uid.to_string())),
        Some(mount.join(format!(".Trash-{uid}"))),
    ]
    .into_iter()
    .flatten()
    .filter(|trash| is_real_dir(trash))
    .map(|trash| (mount.clone(), trash))
    .collect()
}

pub(super) fn home_trash() -> Result<PathBuf, String> {
    dirs::data_dir()
        .map(|data| data.join("Trash"))
        .ok_or_else(|| t!(L10N, "rover-trash-home-missing"))
}

pub(super) struct TrashTarget {
    pub trash: PathBuf,
    pub top_dir: Option<PathBuf>,
}

pub(super) fn trash_for(path: &Path) -> Result<TrashTarget, String> {
    let home = home_trash()?;
    let device = device_of(path.parent().unwrap_or(path))?;
    let home_device = device_of(existing_ancestor(&home))?;
    if device == home_device {
        return Ok(TrashTarget {
            trash: home,
            top_dir: None,
        });
    }
    let top_dir = mount_top(path, device);
    let uid = current_uid();
    let shared = top_dir.join(".Trash");
    let trash = if is_sticky_dir(&shared) {
        shared.join(uid.to_string())
    } else {
        top_dir.join(format!(".Trash-{uid}"))
    };
    Ok(TrashTarget {
        trash,
        top_dir: Some(top_dir),
    })
}

pub(super) fn parse_trashinfo(path: &Path, trash: &Path) -> Option<(String, Option<i64>)> {
    let content = fs::read_to_string(path).ok()?;
    let mut original_path = None;
    let mut deleted_at = None;
    for line in content.lines() {
        if let Some(value) = line.strip_prefix("Path=") {
            let recorded =
                PathBuf::from(percent_decode_str(value).decode_utf8_lossy().into_owned());
            original_path = match top_dir(trash) {
                Some(top) => descends(&recorded).then(|| top.join(&recorded)),
                None => recorded.is_absolute().then_some(recorded),
            }
            .map(|path| path.to_string_lossy().into_owned());
        } else if let Some(value) = line.strip_prefix("DeletionDate=")
            && let Ok(date) = NaiveDateTime::parse_from_str(value, "%Y-%m-%dT%H:%M:%S")
        {
            deleted_at = date
                .and_local_timezone(Local)
                .earliest()
                .map(|date| date.timestamp());
        }
    }
    Some((original_path?, deleted_at))
}

fn descends(path: &Path) -> bool {
    path.components()
        .all(|component| matches!(component, Component::Normal(_)))
}

fn top_dir(trash: &Path) -> Option<&Path> {
    let name = trash.file_name()?.to_string_lossy();
    if name.starts_with(".Trash-") {
        return trash.parent();
    }
    let parent = trash.parent()?;
    (parent.file_name()? == ".Trash")
        .then(|| parent.parent())
        .flatten()
}

fn mount_top(path: &Path, device: u64) -> PathBuf {
    let mut top = path.parent().unwrap_or(path);
    while let Some(parent) = top.parent()
        && device_of(parent).is_ok_and(|parent_device| parent_device == device)
    {
        top = parent;
    }
    top.to_path_buf()
}

fn existing_ancestor(path: &Path) -> &Path {
    path.ancestors()
        .find(|ancestor| ancestor.exists())
        .unwrap_or(Path::new("/"))
}

fn device_of(path: &Path) -> Result<u64, String> {
    fs::metadata(path)
        .map(|metadata| metadata.dev())
        .map_err(|error| error.to_string())
}

fn current_uid() -> u32 {
    unsafe { libc::geteuid() }
}

fn is_sticky_dir(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .is_ok_and(|metadata| metadata.is_dir() && metadata.mode() & 0o1000 != 0)
}

fn is_real_dir(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_dir())
}
