use std::fs::{self, Metadata, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

/// What changes about a file when something else writes to it: when it was written, and how long it is.
#[adler::data]
#[derive(Clone, PartialEq, Eq)]
pub struct Stamp(String);

impl Stamp {
    pub fn of(path: &Path) -> io::Result<Self> {
        fs::metadata(path).map(|metadata| Self::new(&metadata))
    }

    fn new(metadata: &Metadata) -> Self {
        let (seconds, rest) = (metadata.mtime(), metadata.mtime_nsec());
        Self(format!("{seconds}.{rest} {}", metadata.len()))
    }
}

static WRITTEN: AtomicU64 = AtomicU64::new(0);

/// Puts bytes in the place of a file in one step, so that it is never half written. What it links to
/// and who may read it stay the same.
pub fn replace(path: &Path, bytes: &[u8]) -> io::Result<Stamp> {
    let target = fs::canonicalize(path).unwrap_or_else(|_| path.to_owned());
    let known = fs::metadata(&target).ok();
    let name = target.file_name().ok_or(io::ErrorKind::InvalidFilename)?;
    let beside = target.with_file_name(format!(
        ".{}.draft-{}-{}",
        name.to_string_lossy(),
        std::process::id(),
        WRITTEN.fetch_add(1, Ordering::Relaxed)
    ));
    let written = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(if known.is_some() { 0o600 } else { 0o666 })
        .open(&beside)
        .and_then(|mut file| {
            file.write_all(bytes)?;
            if let Some(known) = known {
                file.set_permissions(known.permissions())?;
            }
            file.sync_all()?;
            file.metadata()
        })
        .and_then(|metadata| fs::rename(&beside, &target).map(|()| Stamp::new(&metadata)));
    if written.is_err() {
        let _ = fs::remove_file(&beside);
    }
    written
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::{PermissionsExt, symlink};

    use super::*;

    #[test]
    fn a_saved_file_keeps_its_link_and_who_may_run_it() {
        let folder = std::env::temp_dir().join(format!("draft-write-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let (file, link) = (folder.join("run.sh"), folder.join("link.sh"));
        fs::write(&file, "echo one").unwrap();
        fs::set_permissions(&file, fs::Permissions::from_mode(0o750)).unwrap();
        symlink(&file, &link).unwrap();

        let stamp = replace(&link, b"echo two").unwrap();

        assert_eq!(fs::read(&file).unwrap(), b"echo two");
        assert_eq!(fs::metadata(&file).unwrap().mode() & 0o777, 0o750);
        assert!(fs::symlink_metadata(&link).unwrap().is_symlink());
        assert!(stamp == Stamp::of(&link).unwrap());
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);
        fs::remove_dir_all(&folder).unwrap();
    }
}
