use std::fs::{self, DirBuilder, File, OpenOptions, TryLockError};
use std::io::{self, Read, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use serde_json::Value;

const MAX_BYTES: usize = 256 * 1024;
const SETTLE: Duration = Duration::from_millis(500);
const MAX_WAIT: Duration = Duration::from_secs(2);

pub struct Session {
    pub tag: String,
    pub restored: Option<Value>,
    pub changes: Changes,
    writer: JoinHandle<()>,
}

#[derive(Clone)]
pub struct Changes(Sender<Option<String>>);

impl Changes {
    pub fn keep(&self, state: &str) {
        if state.len() <= MAX_BYTES {
            let _ = self.0.send(Some(state.to_owned()));
        }
    }
}

impl Session {
    pub fn start(app_id: &str) -> io::Result<Self> {
        let folder = dirs::state_dir()
            .ok_or_else(|| io::Error::other("no state directory"))?
            .join(app_id)
            .join("windows");
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&folder)?;
        let requested = std::env::var("SABINE_RESTORE_WINDOWS").unwrap_or_default();
        let (tag, claim, restored) = Claim::launch(&folder, &requested)?;
        let (changes, queue) = mpsc::channel();
        let writer = thread::Builder::new()
            .name("window state".into())
            .spawn(move || {
                clean(&folder, &requested);
                claim.write_changes(queue);
            })?;
        Ok(Self {
            tag,
            restored,
            changes: Changes(changes),
            writer,
        })
    }

    pub fn finish(self, closed: bool) {
        if closed {
            let _ = self.changes.0.send(None);
        }
        drop(self.changes);
        let _ = self.writer.join();
    }
}

fn valid(key: &str) -> bool {
    key.len() == 32 && key.bytes().all(|c| c.is_ascii_hexdigit())
}

fn clean(folder: &Path, requested: &str) {
    let Ok(entries) = fs::read_dir(folder) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().is_some_and(|ext| ext == "lock")
            && let Some(key) = path.file_stem().and_then(|s| s.to_str())
            && valid(key)
            && !requested.split_whitespace().any(|k| k == key)
            && let Ok(Some(unclaimed)) = Claim::take(path.with_extension("json"))
        {
            unclaimed.remove();
        }
    }
}

struct Claim {
    path: PathBuf,
    _lock: File,
}

impl Claim {
    fn launch(folder: &Path, requested: &str) -> io::Result<(String, Self, Option<Value>)> {
        if std::env::args_os().len() == 1 {
            for key in requested.split_whitespace().filter(|k| valid(k)) {
                let path = folder.join(format!("{key}.json"));
                if path.is_file()
                    && let Some(claim) = Self::take(path)?
                {
                    if let Some(state) = claim.load() {
                        return Ok((key.to_owned(), claim, Some(state)));
                    }
                    claim.remove();
                }
            }
        }
        let key = gio::glib::uuid_string_random().replace('-', "");
        let path = folder.join(format!("{key}.json"));
        let claim =
            Self::take(path)?.ok_or_else(|| io::Error::other("window key already taken"))?;
        Ok((key, claim, None))
    }

    fn take(path: PathBuf) -> io::Result<Option<Self>> {
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .mode(0o600)
            .open(path.with_extension("lock"))?;
        match file.try_lock() {
            Ok(()) => Ok(Some(Self { path, _lock: file })),
            Err(TryLockError::WouldBlock) => Ok(None),
            Err(TryLockError::Error(err)) => Err(err),
        }
    }

    fn load(&self) -> Option<Value> {
        let file = File::open(&self.path).ok()?;
        let mut bytes = vec![];
        file.take((MAX_BYTES + 1) as u64)
            .read_to_end(&mut bytes)
            .ok()?;
        if bytes.len() > MAX_BYTES {
            return None;
        }
        serde_json::from_slice(&bytes).ok()
    }

    fn remove(self) {
        for ext in ["json", "new", "lock"] {
            let _ = fs::remove_file(self.path.with_extension(ext));
        }
    }

    fn write_changes(self, queue: Receiver<Option<String>>) {
        let mut previous = String::new();
        while let Ok(mut value) = queue.recv() {
            let deadline = Instant::now() + MAX_WAIT;
            while value.is_some() {
                let remaining = deadline.saturating_duration_since(Instant::now());
                if remaining.is_zero() {
                    break;
                }
                match queue.recv_timeout(SETTLE.min(remaining)) {
                    Ok(next) => value = next,
                    Err(RecvTimeoutError::Disconnected | RecvTimeoutError::Timeout) => break,
                }
            }
            let Some(value) = value else {
                return self.remove();
            };
            if value == previous {
                continue;
            }
            match self.write(&value) {
                Ok(()) => previous = value,
                Err(error) => eprintln!("Could not save window state: {error}"),
            }
        }
    }

    fn write(&self, value: &str) -> io::Result<()> {
        let temporary = self.path.with_extension("new");
        let mut file = OpenOptions::new()
            .create(true)
            .truncate(true)
            .write(true)
            .custom_flags(libc::O_NOFOLLOW)
            .mode(0o600)
            .open(&temporary)?;
        file.write_all(value.as_bytes())?;
        file.sync_all()?;
        fs::rename(temporary, &self.path)
    }
}
