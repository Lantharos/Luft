use std::io::{self, Write};
use std::path::{Path, PathBuf};

use rustix::fs::{XattrFlags, lgetxattr, lsetxattr};
use rustix::io::Errno;

pub const STATE: &str = "/var/lib/trustd";
pub const RUNTIME: &str = "/run/trustd";

pub fn state(name: &str) -> PathBuf {
    PathBuf::from(STATE).join(name)
}

pub fn ensure_private(path: impl AsRef<Path>) -> io::Result<()> {
    use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
    let path = path.as_ref();
    std::fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(path)?;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700))
}

pub fn write_private(path: &Path, contents: &[u8]) -> io::Result<()> {
    let parent = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    let mut file = tempfile::NamedTempFile::new_in(parent)?;
    file.write_all(contents)?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

pub fn copy_label(from: &Path, to: &Path) -> io::Result<()> {
    const LABEL: &str = "security.selinux";
    let mut label = [0; 1024];
    match lgetxattr(from, LABEL, &mut label[..]) {
        Ok(length) => Ok(lsetxattr(to, LABEL, &label[..length], XattrFlags::empty())?),
        Err(Errno::NODATA | Errno::OPNOTSUPP) => Ok(()),
        Err(error) => Err(error.into()),
    }
}

pub fn rewrite(path: &Path, contents: &[u8]) -> io::Result<()> {
    let parent = path.parent().ok_or(io::ErrorKind::InvalidInput)?;
    let mut file = tempfile::NamedTempFile::new_in(parent)?;
    file.write_all(contents)?;
    file.as_file()
        .set_permissions(path.symlink_metadata()?.permissions())?;
    copy_label(path, file.path())?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    std::fs::File::open(parent)?.sync_all()
}
