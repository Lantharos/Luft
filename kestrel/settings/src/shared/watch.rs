use std::collections::HashMap;
use std::ffi::OsStr;
use std::io;
use std::mem::MaybeUninit;
use std::os::fd::OwnedFd;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rustix::fs::inotify::{self, CreateFlags, ReadFlags, WatchFlags};
use tokio::io::unix::AsyncFd;

const SETTLE: Duration = Duration::from_secs(1);

struct Directory {
    path: PathBuf,
    recursive: bool,
}

pub struct TreeWatch {
    inotify: AsyncFd<OwnedFd>,
    roots: Vec<PathBuf>,
    directories: HashMap<i32, Directory>,
}

impl TreeWatch {
    pub fn new(roots: impl IntoIterator<Item = PathBuf>) -> io::Result<Self> {
        let inotify = inotify::init(CreateFlags::NONBLOCK | CreateFlags::CLOEXEC)?;
        // SAFETY: the AsyncFd owns the inotify descriptor, so it stays open for its whole life.
        let inotify = unsafe { AsyncFd::register(inotify)? };
        let mut watch = Self {
            inotify,
            roots: Vec::new(),
            directories: HashMap::new(),
        };
        for root in roots {
            watch.follow(&root, true);
            watch.roots.push(root);
        }
        Ok(watch)
    }

    fn follow(&mut self, path: &Path, recursive: bool) -> bool {
        self.attach(path, recursive)
            || (path
                .parent()
                .is_some_and(|parent| self.follow(parent, false))
                && self.attach(path, recursive))
    }

    fn attach(&mut self, path: &Path, recursive: bool) -> bool {
        let mut flags = WatchFlags::CREATE
            | WatchFlags::MOVED_TO
            | WatchFlags::MOVE_SELF
            | WatchFlags::DELETE_SELF
            | WatchFlags::MASK_ADD
            | WatchFlags::ONLYDIR;
        if recursive {
            flags |= WatchFlags::CLOSE_WRITE | WatchFlags::DELETE | WatchFlags::MOVED_FROM;
        }
        let Ok(wd) = inotify::add_watch(self.inotify.get_ref(), path, flags) else {
            return false;
        };
        if self
            .directories
            .get(&wd)
            .is_some_and(|dir| dir.recursive || !recursive)
        {
            return true;
        }
        self.directories.insert(
            wd,
            Directory {
                path: path.to_owned(),
                recursive,
            },
        );
        if recursive && let Ok(entries) = std::fs::read_dir(path) {
            for entry in entries.flatten() {
                if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                    self.attach(&entry.path(), true);
                }
            }
        }
        true
    }

    fn detach(&mut self, path: &Path) {
        self.directories.retain(|&wd, directory| {
            if !directory.path.starts_with(path) {
                return true;
            }
            let _ = inotify::remove_watch(self.inotify.get_ref(), wd);
            false
        });
    }

    pub async fn changed(&mut self) {
        self.drain().await;
        while tokio::time::timeout(SETTLE, self.drain()).await.is_ok() {}
    }

    async fn drain(&mut self) {
        while !self.read_changes().await {}
    }

    async fn read_changes(&mut self) -> bool {
        let Ok(mut ready) = self.inotify.readable().await else {
            return std::future::pending().await;
        };
        let mut buffer = [MaybeUninit::uninit(); 4096];
        let mut changed = false;
        let mut created = Vec::new();
        let mut moved = Vec::new();
        let mut roots = Vec::new();
        let mut reader = inotify::Reader::new(ready.get_inner(), &mut buffer);
        while let Ok(event) = reader.next() {
            let Some(dir) = self.directories.get(&event.wd()) else {
                continue;
            };
            changed |= dir.recursive;
            let flags = event.events();
            if flags.intersects(ReadFlags::MOVE_SELF | ReadFlags::DELETE_SELF | ReadFlags::IGNORED)
            {
                moved.push(dir.path.clone());
                roots.extend(
                    self.roots
                        .iter()
                        .filter(|root| root.starts_with(&dir.path))
                        .cloned(),
                );
            } else if flags.contains(ReadFlags::ISDIR)
                && flags.intersects(ReadFlags::CREATE | ReadFlags::MOVED_TO)
                && let Some(name) = event.file_name()
            {
                let child = dir.path.join(OsStr::from_bytes(name.to_bytes()));
                if dir.recursive {
                    created.push(child);
                } else {
                    roots.extend(
                        self.roots
                            .iter()
                            .filter(|root| root.starts_with(&child))
                            .cloned(),
                    );
                }
            }
        }
        ready.clear_ready();
        for path in moved {
            self.detach(&path);
        }
        for path in created {
            self.attach(&path, true);
        }
        for root in roots {
            changed |= self.follow(&root, true);
        }
        changed
    }
}
