use std::ffi::{CStr, CString};
use std::io;
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use rustix::fs::{AtFlags, CWD, Dir, Mode, OFlags, openat, unlinkat};
use rustix::io::Errno;

/// Removes an item and everything in it, without following a link. `proceed`
/// is asked before each file and folder and stops the removal by failing.
pub fn remove(path: &Path, mut proceed: impl FnMut() -> io::Result<()>) -> io::Result<()> {
    let name = CString::new(path.as_os_str().as_bytes())?;
    remove_in(CWD, &name, &mut proceed)
}

/// Like [`remove`], for an item named inside an open folder.
pub fn remove_in(
    folder: impl AsFd,
    name: &CStr,
    proceed: &mut impl FnMut() -> io::Result<()>,
) -> io::Result<()> {
    proceed()?;
    match unlinkat(&folder, name, AtFlags::empty()) {
        Err(Errno::ISDIR) => {
            let inside = enter(&folder, name)?;
            for entry in Dir::read_from(&inside)? {
                let entry = entry?;
                let name = entry.file_name();
                if name == c"." || name == c".." {
                    continue;
                }
                match remove_in(&inside, name, proceed) {
                    Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                    removed => removed?,
                }
            }
            Ok(unlinkat(&folder, name, AtFlags::REMOVEDIR)?)
        }
        removed => Ok(removed?),
    }
}

/// Opens a folder inside another one, refusing a link in its place.
pub fn enter(folder: impl AsFd, name: &CStr) -> io::Result<OwnedFd> {
    Ok(openat(
        folder,
        name,
        OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )?)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::os::unix::fs::symlink;

    use super::*;

    #[test]
    fn stops_partway_and_never_leaves_the_folder() {
        let scratch = tempfile::tempdir().unwrap();
        let root = scratch.path();
        fs::create_dir_all(root.join("tree/inner")).unwrap();
        fs::create_dir(root.join("outside")).unwrap();
        fs::write(root.join("outside/precious"), "kept").unwrap();
        for name in ["one", "two", "inner/three"] {
            fs::write(root.join("tree").join(name), name).unwrap();
        }
        symlink(root.join("outside"), root.join("tree/way-out")).unwrap();

        let mut left = 2;
        let stopped = remove(&root.join("tree"), || {
            left -= 1;
            if left < 0 {
                return Err(io::Error::other("stop"));
            }
            Ok(())
        });
        assert!(stopped.is_err());
        assert!(root.join("tree").exists());

        remove(&root.join("tree"), || Ok(())).unwrap();
        assert!(!root.join("tree").exists());
        assert!(root.join("outside/precious").exists());
    }
}
