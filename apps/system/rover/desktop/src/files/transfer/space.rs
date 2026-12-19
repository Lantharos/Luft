use std::ffi::CString;
use std::fs;
use std::mem::MaybeUninit;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use luft_i18n::t;

use crate::l10n::L10N;
use crate::locations::drives;

pub(super) fn ensure_space(destination: &Path, required_bytes: u64) -> Result<(), String> {
    if required_bytes == 0 {
        return Ok(());
    }
    let available = available_space(destination)?;
    if available >= required_bytes {
        return Ok(());
    }
    let needed = format_bytes(required_bytes);
    let available = format_bytes(available);
    let drive = drives::drive_for_path(destination)
        .map(|drive| drive.name)
        .or_else(|| file_name(destination));
    Err(match drive {
        Some(drive) => t!(
            L10N,
            "rover-operations-no-space",
            drive = drive,
            needed = needed,
            available = available
        ),
        None => t!(
            L10N,
            "rover-operations-no-space-here",
            needed = needed,
            available = available
        ),
    })
}

pub(super) fn drive_folder(destination: &Path) -> String {
    drives::drive_for_path(destination).map_or_else(
        || destination.to_string_lossy().into_owned(),
        |drive| drive.mount_point,
    )
}

pub(super) fn crosses_device(sources: &[(PathBuf, PathBuf)]) -> bool {
    sources.iter().any(|(source, destination)| {
        match (fs::symlink_metadata(source), fs::metadata(destination)) {
            (Ok(source), Ok(destination)) => source.dev() != destination.dev(),
            _ => true,
        }
    })
}

pub(crate) fn path_size(path: &Path) -> u64 {
    walkdir::WalkDir::new(path)
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.metadata().ok())
        .filter(walkdir::Metadata::is_file)
        .map(|metadata| metadata.len())
        .sum()
}

pub(super) fn path_items(path: &Path) -> usize {
    walkdir::WalkDir::new(path).into_iter().flatten().count()
}

pub(super) fn file_name(path: &Path) -> Option<String> {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
}

fn available_space(path: &Path) -> Result<u64, String> {
    let path = CString::new(path.as_os_str().as_bytes())
        .map_err(|_| t!(L10N, "rover-operations-invalid-destination"))?;
    let mut stat = MaybeUninit::<libc::statvfs>::uninit();
    if unsafe { libc::statvfs(path.as_ptr(), stat.as_mut_ptr()) } != 0 {
        return Err(t!(L10N, "rover-operations-free-space-unknown"));
    }
    let stat = unsafe { stat.assume_init() };
    Ok(stat.f_bavail * stat.f_frsize)
}

fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = [
        "rover-size-kilobytes",
        "rover-size-megabytes",
        "rover-size-gigabytes",
        "rover-size-terabytes",
        "rover-size-petabytes",
    ];
    if bytes < 1000 {
        return t!(L10N, "rover-size-bytes", count = bytes);
    }
    let mut size = bytes as f64 / 1000.0;
    let mut unit = 0;
    while size >= 1000.0 && unit < UNITS.len() - 1 {
        size /= 1000.0;
        unit += 1;
    }
    let digits = if size >= 100.0 { 0 } else { 1 };
    t!(L10N, UNITS[unit], size = format!("{size:.digits$}"))
}
