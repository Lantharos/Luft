pub mod copy;

use crate::l10n::L10N;
use luft_i18n::t;
use std::fs::File;
use std::os::fd::OwnedFd;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::events::Events;
use luft_app::dbus::objects::Objects;
use luft_app::portal::{self, FileChooser, Filter};
use parking_lot::Mutex;
use serde::Serialize;

use crate::actions::hold::Hold;
use crate::actions::mounting;
use crate::udisks::{self, BLOCK, no_options};
use copy::Direction;

const IMAGE_PATTERNS: &[&str] = &["*.iso", "*.img", "*.raw", "*.bin"];

#[derive(Clone, Default)]
pub struct Imaging {
    running: Arc<Mutex<Option<Arc<AtomicBool>>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChosenImage {
    path: String,
    name: String,
    size: u64,
}

impl ChosenImage {
    pub fn read(path: &Path) -> Result<Self, String> {
        let size = std::fs::metadata(path)
            .map_err(|error| error.to_string())?
            .len();
        Ok(Self {
            name: path
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_default(),
            path: path.to_string_lossy().into_owned(),
            size,
        })
    }

    pub fn is_image(path: &Path) -> bool {
        path.is_file()
            && path
                .extension()
                .and_then(|extension| extension.to_str())
                .is_some_and(|extension| {
                    IMAGE_PATTERNS
                        .iter()
                        .any(|pattern| pattern[2..].eq_ignore_ascii_case(extension))
                })
    }
}

pub fn default_folder() -> String {
    gio::glib::user_special_dir(gio::glib::UserDirectory::Documents)
        .unwrap_or_else(gio::glib::home_dir)
        .to_string_lossy()
        .into_owned()
}

pub async fn choose() -> Result<Option<ChosenImage>, String> {
    let name = t!(L10N, "disks-image-filter");
    let filter = Filter {
        name: &name,
        patterns: IMAGE_PATTERNS
            .iter()
            .map(|pattern| pattern.to_string())
            .collect(),
    };
    let Some(uri) = portal::open_file(&t!(L10N, "disks-image-choose"), filter).await? else {
        return Ok(None);
    };
    let path = portal::uri_path(&uri).ok_or_else(|| t!(L10N, "disks-image-not-local"))?;
    ChosenImage::read(&path).map(Some)
}

pub async fn choose_folder(current: &Path) -> Result<Option<String>, String> {
    let chosen = FileChooser {
        title: &t!(L10N, "disks-image-choose-folder"),
        current_folder: Some(current),
        ..FileChooser::default()
    }
    .open_folder()
    .await?;
    Ok(chosen
        .and_then(|uri| portal::uri_path(&uri))
        .map(|path| path.to_string_lossy().into_owned()))
}

async fn open_for_backup(objects: &Objects, block: &str) -> Result<(Vec<String>, File), String> {
    let mounted = mounting::release_all(objects, block).await?;
    match udisks::call::<zbus::OwnedFd>(block, BLOCK, "OpenForBackup", &(no_options(),)).await {
        Ok(source) => Ok((mounted, File::from(OwnedFd::from(source)))),
        Err(error) => {
            mounting::mount_again(&mounted).await;
            Err(error)
        }
    }
}

/// The one copy that may run at a time, held until it ends.
struct Job {
    running: Arc<Mutex<Option<Arc<AtomicBool>>>>,
    cancelled: Arc<AtomicBool>,
}

impl Job {
    fn start(self, events: &Events, block: &str, direction: Direction) {
        let events = events.clone();
        let block = block.to_owned();
        std::thread::spawn(move || {
            let _hold = luft_app::block_on(Hold::take(&direction.reason()));
            copy::run(&events, &block, direction, &self.cancelled);
        });
    }
}

impl Drop for Job {
    fn drop(&mut self) {
        *self.running.lock() = None;
    }
}

impl Imaging {
    pub async fn save(
        &self,
        events: &Events,
        block: &str,
        destination: &Path,
    ) -> Result<(), String> {
        let job = self.claim()?;
        if destination.exists() {
            return Err(t!(L10N, "disks-image-exists"));
        }
        let objects = udisks::objects().await?;
        let size = objects
            .get(block, BLOCK)
            .and_then(|target| target.get::<u64>("Size"))
            .unwrap_or(0);
        let output = File::create_new(destination).map_err(|error| error.to_string())?;
        let (mounted, source) = match open_for_backup(&objects, block).await {
            Ok(opened) => opened,
            Err(error) => {
                let _ = std::fs::remove_file(destination);
                return Err(error);
            }
        };
        job.start(
            events,
            block,
            Direction::Create {
                source,
                output,
                destination: destination.to_path_buf(),
                size,
                mounted,
            },
        );
        Ok(())
    }

    pub async fn write(&self, events: &Events, block: &str, image: &Path) -> Result<(), String> {
        let job = self.claim()?;
        let input = File::open(image).map_err(|error| error.to_string())?;
        let objects = udisks::objects().await?;
        let capacity = objects
            .get(block, BLOCK)
            .and_then(|target| target.get::<u64>("Size"))
            .unwrap_or(0);
        let size = input.metadata().map_err(|error| error.to_string())?.len();
        if size > capacity {
            return Err(t!(L10N, "disks-image-too-big"));
        }
        mounting::release_all(&objects, block).await?;
        let target: zbus::OwnedFd =
            udisks::call(block, BLOCK, "OpenForRestore", &(no_options(),)).await?;
        job.start(
            events,
            block,
            Direction::Restore {
                input,
                target: File::from(OwnedFd::from(target)),
                size,
            },
        );
        Ok(())
    }

    pub fn cancel(&self) {
        if let Some(cancelled) = self.running.lock().as_ref() {
            cancelled.store(true, Ordering::Relaxed);
        }
    }

    fn claim(&self) -> Result<Job, String> {
        let mut running = self.running.lock();
        if running.is_some() {
            return Err(t!(L10N, "disks-image-busy"));
        }
        let cancelled = Arc::new(AtomicBool::new(false));
        *running = Some(cancelled.clone());
        Ok(Job {
            running: self.running.clone(),
            cancelled,
        })
    }
}
