mod chosen;
mod copy;

use std::fs::File;
use std::os::fd::OwnedFd;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use luft_i18n::t;
use parking_lot::Mutex;
use tokio::sync::watch;

use crate::actions::guard::Guard;
use crate::actions::{mounting, permission};
use crate::copying::open_for_backup;
use crate::l10n::L10N;
use crate::udisks::{self, BLOCK, no_options};

pub use chosen::{ChosenImage, choose, choose_folder, default_folder};
use copy::Direction;
pub use copy::{Copying, ImageProgress};

struct Running {
    stopped: Arc<AtomicBool>,
    ended: watch::Receiver<()>,
}

/// Saves drives as disk images and writes those to drives, one at a time.
#[derive(Clone, Default)]
pub struct Imaging(Arc<Mutex<Option<Running>>>);

/// The one copy that may run at a time, held until it ends.
struct Claim {
    imaging: Imaging,
    stopped: Arc<AtomicBool>,
    _ended: watch::Sender<()>,
}

impl Drop for Claim {
    fn drop(&mut self) {
        *self.imaging.0.lock() = None;
    }
}

impl Imaging {
    /// Gets ready to save a drive or a partition as a new file.
    pub async fn save(&self, block: &str, destination: &Path) -> Result<Copying, String> {
        Guard::spare(block).await?;
        let claim = self.claim()?;
        if destination.exists() {
            return Err(t!(L10N, "disks-image-exists"));
        }
        let objects = udisks::objects().await?;
        let size = objects
            .get(block, BLOCK)
            .and_then(|target| target.get::<u64>("Size"))
            .ok_or_else(|| t!(L10N, "disks-drive-gone"))?;
        let leave = permission::ask().await?;
        let output = File::create_new(destination).map_err(|error| error.to_string())?;
        let (mounted, source) = match open_for_backup(&objects, block).await {
            Ok(opened) => opened,
            Err(error) => {
                let _ = std::fs::remove_file(destination);
                return Err(error);
            }
        };
        let direction = Direction::Create {
            source,
            output,
            destination: destination.to_path_buf(),
            mounted,
        };
        Ok(Copying::new(block, direction, size, leave, claim))
    }

    /// Gets ready to put a disk image on a drive or a partition.
    pub async fn write(&self, block: &str, image: &Path) -> Result<Copying, String> {
        Guard::spare(block).await?;
        let claim = self.claim()?;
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
        let leave = permission::ask().await?;
        mounting::release_all(&objects, block).await?;
        let target: zbus::OwnedFd =
            udisks::call(block, BLOCK, "OpenForRestore", &(no_options(),)).await?;
        let direction = Direction::Restore {
            input,
            target: File::from(OwnedFd::from(target)),
        };
        Ok(Copying::new(block, direction, size, leave, claim))
    }

    /// Stops what's being copied, and returns once nothing is left of it.
    pub async fn stop(&self) {
        let ended = self.0.lock().as_ref().map(|running| {
            running.stopped.store(true, Ordering::Relaxed);
            running.ended.clone()
        });
        if let Some(mut ended) = ended {
            while ended.changed().await.is_ok() {}
        }
    }

    fn claim(&self) -> Result<Claim, String> {
        let mut running = self.0.lock();
        if running.is_some() {
            return Err(t!(L10N, "disks-image-busy"));
        }
        let stopped = Arc::new(AtomicBool::new(false));
        let (_ended, ended) = watch::channel(());
        *running = Some(Running {
            stopped: stopped.clone(),
            ended,
        });
        Ok(Claim {
            imaging: self.clone(),
            stopped,
            _ended,
        })
    }
}
