use std::ffi::CStr;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io;
use std::os::fd::AsFd;

use rustix::fs::{AtFlags, Dir, FileType, Stat, statat};

use super::place::{Place, enter};

/// What a copy was made from: a sum over every file, folder and link in it,
/// so an original that changed since can be told apart before it's removed.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Seen(u64);

impl Seen {
    /// Adds an item in the folder that was added as `folder`, answering what
    /// the items inside it are added with.
    pub fn add(&mut self, folder: u64, name: &CStr, stat: &Stat) -> u64 {
        let mut hasher = DefaultHasher::new();
        (folder, name).hash(&mut hasher);
        let item = hasher.finish();
        if FileType::from_raw_mode(stat.st_mode) != FileType::Directory {
            (stat.st_ino, stat.st_size).hash(&mut hasher);
            (stat.st_mtime, stat.st_mtime_nsec).hash(&mut hasher);
        }
        self.0 = self.0.wrapping_add(hasher.finish());
        item
    }

    pub fn is_all_of(self, original: &Place) -> io::Result<bool> {
        let mut now = Self::default();
        now.look(&original.folder, &original.name, 0)?;
        Ok(now == self)
    }

    fn look(&mut self, folder: impl AsFd, name: &CStr, inside: u64) -> io::Result<()> {
        let stat = statat(&folder, name, AtFlags::SYMLINK_NOFOLLOW)?;
        let item = self.add(inside, name, &stat);
        if FileType::from_raw_mode(stat.st_mode) == FileType::Directory {
            let opened = enter(&folder, name)?;
            for entry in Dir::read_from(&opened)? {
                let entry = entry?;
                let name = entry.file_name();
                if name != c"." && name != c".." {
                    self.look(&opened, name, item)?;
                }
            }
        }
        Ok(())
    }
}
