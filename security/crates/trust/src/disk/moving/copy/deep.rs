use std::borrow::Cow;
use std::fs::File;
use std::os::fd::AsRawFd;
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use anyhow::{Context, Result};

const LONGEST_NAME: usize = 255;
/// A path with a name after it still has to fit, along with the byte that ends it.
const LONGEST: usize = libc::PATH_MAX as usize - LONGEST_NAME - 2;

struct Held {
    _folder: File,
    through: PathBuf,
    path: PathBuf,
}

/// Folders so deep that nothing in them has a path the system takes. They're held open, and
/// what's in them is reached from there.
#[derive(Default)]
pub(super) struct Deep(Mutex<Vec<Held>>);

impl Deep {
    /// A path to `folder` that has room for the names in it, for as long as this exists.
    pub fn reach(&self, folder: PathBuf) -> Result<PathBuf> {
        if folder.as_os_str().len() <= LONGEST {
            return Ok(folder);
        }
        let held = File::options()
            .read(true)
            .custom_flags(libc::O_PATH | libc::O_DIRECTORY | libc::O_NOFOLLOW)
            .open(&folder)
            .with_context(|| format!("{} couldn't be opened", folder.display()))?;
        let through = PathBuf::from(format!(
            "/proc/{}/fd/{}/.",
            std::process::id(),
            held.as_raw_fd()
        ));
        let path = self.real(&folder).into_owned();
        self.0.lock().expect("deep folders").push(Held {
            _folder: held,
            through: through.clone(),
            path,
        });
        Ok(through)
    }

    pub fn real<'a>(&self, path: &'a Path) -> Cow<'a, Path> {
        self.0
            .lock()
            .expect("deep folders")
            .iter()
            .find_map(|held| Some(held.path.join(path.strip_prefix(&held.through).ok()?)))
            .map_or(Cow::Borrowed(path), Cow::Owned)
    }
}
