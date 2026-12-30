mod mount_table;
mod mounts;
mod watch;
mod windows;

use std::collections::{HashMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::mem::MaybeUninit;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use gio::prelude::*;
use luft_app::launch;
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;

#[cfg(test)]
pub(crate) use mount_table::parse_mountinfo;
pub(crate) use mount_table::{MountEntry, mount_table};
pub use watch::watch_mounts;
pub use windows::{closed_windows, open_windows};

const DISKS: &str = "com.lantharos.disks.desktop";
const GIB: u64 = 1024 * 1024 * 1024;
const SAMPLE_SYSTEM_SPACE: (u64, u64) = (931 * GIB, 612 * GIB);
const SAMPLE_DRIVE_SPACE: (u64, u64) = (64 * GIB, 41 * GIB);

#[derive(Debug, Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub name: String,
    pub mount_point: String,
    #[serde(skip)]
    pub device: String,
    pub total_space: u64,
    pub available_space: u64,
    pub used_space: u64,
    pub is_removable: bool,
    pub can_unmount: bool,
    pub foreign: bool,
}

/// The drives to list, and the volume the person's home has to itself, whose free space is what
/// their files can take up.
#[derive(Debug, Serialize, Type)]
pub struct Drives {
    list: Vec<DriveInfo>,
    home: Option<DriveInfo>,
}

struct Space {
    total: u64,
    used: u64,
    available: u64,
    read_only: bool,
}

/// The folders that show up as drives of their own.
pub(crate) fn drive_folders() -> HashSet<PathBuf> {
    mounts::drives()
        .into_iter()
        .map(|drive| drive.folder.into())
        .collect()
}

fn info(drive: mounts::Drive, labels: &HashMap<String, String>) -> Option<DriveInfo> {
    let mounts::Drive { mount, folder } = drive;
    let space = disk_space(&mount.mount_point)?;
    let user_media = mounts::is_user_media(&folder);
    let is_removable = is_removable_device(&mount.device).unwrap_or(user_media);
    Some(DriveInfo {
        name: if folder == "/" {
            t!(L10N, "rover-drives-system")
        } else {
            fs::canonicalize(&mount.device)
                .ok()
                .and_then(|device| labels.get(device.to_string_lossy().as_ref()).cloned())
                .unwrap_or_else(|| fallback_name(&folder))
        },
        can_unmount: is_removable || user_media,
        is_removable,
        foreign: !space.read_only && belongs_to_someone_else(&folder),
        mount_point: folder,
        device: mount.device,
        total_space: space.total,
        available_space: space.available,
        used_space: space.used,
    })
}

pub fn list_drives() -> Vec<DriveInfo> {
    let labels = device_labels();
    let mut drives: Vec<DriveInfo> = mounts::drives()
        .into_iter()
        .filter_map(|drive| info(drive, &labels))
        .collect();
    drives.sort_by(|a, b| {
        (a.mount_point != "/")
            .cmp(&(b.mount_point != "/"))
            .then_with(|| a.name.cmp(&b.name))
    });
    drives
}

fn home() -> Option<DriveInfo> {
    let home = gio::glib::home_dir();
    let mount = mounts::home_volume(&home)?;
    let space = disk_space(&mount.mount_point)?;
    Some(DriveInfo {
        name: t!(L10N, "rover-drives-home"),
        mount_point: home.to_string_lossy().into_owned(),
        device: mount.device,
        total_space: space.total,
        available_space: space.available,
        used_space: space.used,
        is_removable: false,
        can_unmount: false,
        foreign: false,
    })
}

pub fn drives() -> Drives {
    Drives {
        list: list_drives(),
        home: home(),
    }
}

pub(crate) fn drive_for_path(path: &Path) -> Option<DriveInfo> {
    list_drives()
        .into_iter()
        .chain(home())
        .filter(|drive| path.starts_with(&drive.mount_point))
        .max_by_key(|drive| drive.mount_point.len())
}

pub fn eject_drive(mount_point: String) -> Result<(), String> {
    let drive = list_drives()
        .into_iter()
        .find(|drive| drive.mount_point == mount_point)
        .ok_or_else(|| {
            t!(
                L10N,
                "rover-drives-not-found",
                folder = mount_point.as_str()
            )
        })?;
    if !drive.can_unmount {
        return Err(t!(L10N, "rover-drives-cant-unmount", drive = drive.name));
    }

    let attempts: [(&str, [&str; 3]); 3] = [
        ("gio", ["mount", "-e", &drive.mount_point]),
        ("gio", ["mount", "-u", &drive.mount_point]),
        ("udisksctl", ["unmount", "-b", &drive.device]),
    ];
    let mut errors = Vec::new();
    for (program, args) in attempts {
        match run(program, &args) {
            Ok(()) => return Ok(()),
            Err(error) => errors.push(error),
        }
    }
    Err(t!(
        L10N,
        "rover-drives-eject-failed",
        drive = drive.name,
        error = errors.join("; ")
    ))
}

fn launch_disks(argument: &str, token: Option<&str>) -> Result<(), String> {
    let disks =
        gio_unix::DesktopAppInfo::new(DISKS).ok_or_else(|| t!(L10N, "rover-drives-no-disks"))?;
    launch::start(disks.upcast_ref(), &[argument], token).map_err(|error| error.to_string())
}

pub fn manage(mount_point: &str, token: Option<&str>) -> Result<(), String> {
    launch_disks(&gio::File::for_path(mount_point).uri(), token)
}

pub fn explore(path: &str, token: Option<&str>) -> Result<(), String> {
    let uri = gio::File::for_path(path).uri();
    launch_disks(&uri.replacen("file://", "disks-space://", 1), token)
}

pub fn can_manage() -> bool {
    gio_unix::DesktopAppInfo::new(DISKS).is_some()
}

fn run(program: &str, args: &[&str]) -> Result<(), String> {
    let output = Command::new(program)
        .args(args)
        .output()
        .map_err(|error| format!("{program}: {error}"))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    Err(if stderr.is_empty() {
        t!(
            L10N,
            "rover-drives-tool-exited",
            program = program,
            status = output.status.to_string()
        )
    } else {
        format!("{program}: {stderr}")
    })
}

pub fn usage(path: &str) -> Option<[u64; 3]> {
    let space = if path == "/" {
        let drive = mounts::drives()
            .into_iter()
            .find(|drive| drive.folder == "/")?;
        disk_space(&drive.mount.mount_point)?
    } else {
        disk_space(path)?
    };
    Some([space.used, space.available, space.total])
}

fn disk_space(mount_point: &str) -> Option<Space> {
    if luft_app::sample_system() {
        let (total, available) = sample_space(mount_point);
        return Some(Space {
            total,
            used: total.saturating_sub(available),
            available,
            read_only: false,
        });
    }
    let path = CString::new(mount_point).ok()?;
    let mut stat = MaybeUninit::<libc::statvfs>::uninit();
    if unsafe { libc::statvfs(path.as_ptr(), stat.as_mut_ptr()) } != 0 {
        return None;
    }
    let stat = unsafe { stat.assume_init() };
    let total = stat.f_blocks * stat.f_frsize;
    (total > 0).then_some(Space {
        total,
        used: (stat.f_blocks - stat.f_bfree) * stat.f_frsize,
        available: stat.f_bavail * stat.f_frsize,
        read_only: stat.f_flag & libc::ST_RDONLY != 0,
    })
}

pub fn belongs_to_someone_else(mount_point: &str) -> bool {
    if luft_app::sample_system() || mount_point == "/" {
        return false;
    }
    let Ok(path) = CString::new(mount_point) else {
        return false;
    };
    fs::metadata(mount_point).is_ok_and(|top| top.uid() != unsafe { libc::getuid() })
        && unsafe { libc::access(path.as_ptr(), libc::W_OK) } != 0
}

fn sample_space(mount_point: &str) -> (u64, u64) {
    if mounts::holds_luft(mount_point) {
        SAMPLE_SYSTEM_SPACE
    } else {
        SAMPLE_DRIVE_SPACE
    }
}

fn device_labels() -> HashMap<String, String> {
    let Ok(entries) = fs::read_dir("/dev/disk/by-label") else {
        return HashMap::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let device = fs::canonicalize(entry.path()).ok()?;
            let label = entry.file_name().to_string_lossy().into_owned();
            Some((
                device.to_string_lossy().into_owned(),
                unescape_label(&label),
            ))
        })
        .collect()
}

fn unescape_label(label: &str) -> String {
    let mut output = Vec::with_capacity(label.len());
    let bytes = label.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'\\'
            && bytes.get(index + 1) == Some(&b'x')
            && let Some(hex) = label.get(index + 2..index + 4)
            && let Ok(byte) = u8::from_str_radix(hex, 16)
        {
            output.push(byte);
            index += 4;
            continue;
        }
        output.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&output).into_owned()
}

fn fallback_name(mount_point: &str) -> String {
    Path::new(mount_point).file_name().map_or_else(
        || mount_point.to_string(),
        |name| name.to_string_lossy().into_owned(),
    )
}

fn is_removable_device(device: &str) -> Option<bool> {
    let disk = disk_of(device)?;
    let path = disk.to_string_lossy();
    Some(
        fs::read_to_string(disk.join("removable")).is_ok_and(|content| content.trim() == "1")
            || path.contains("/usb")
            || path.contains("/mmc"),
    )
}

fn disk_of(device: &str) -> Option<PathBuf> {
    let name = fs::canonicalize(device)
        .ok()?
        .file_name()?
        .to_string_lossy()
        .into_owned();
    let name = fs::read_dir(format!("/sys/class/block/{name}/slaves"))
        .ok()
        .and_then(|mut slaves| slaves.next()?.ok())
        .map_or(name, |slave| {
            slave.file_name().to_string_lossy().into_owned()
        });
    let node = fs::canonicalize(format!("/sys/class/block/{name}")).ok()?;
    if node.join("partition").exists() {
        return node.parent().map(Path::to_path_buf);
    }
    Some(node)
}
