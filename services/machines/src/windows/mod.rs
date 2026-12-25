//! Windows machines, which install themselves: Windows 11 from Microsoft
//! (or a disc you chose) and Fedora's virtio drivers are downloaded once
//! into the cache, an install disc answers everything Windows Setup would
//! ask, and the machine starts and installs until its guest agent answers.

pub mod download;
mod ivshmem;
mod medium;
mod microsoft;
mod regional;
mod unattend;
mod virtio;

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use luft_machines::types::{Account, Graphics, State, Step};

use crate::files;
use crate::hub::{DISK, Hub, lifecycle};
use crate::luft::step;
use crate::qemu::run::Run;
use crate::qemu::{self, args, input};
use download::Progress;
use medium::Medium;

/// The install disc, kept in the machine's folder until Windows installed.
pub const MEDIUM: &str = "install.iso";
const GUEST: &str = "luft-machines/windows/luft-guest-windows.exe";
const GRAPHICS: &str = "luft-machines/windows/graphics.zip";
const PRESS_FOR: Duration = Duration::from_secs(15);
const PRESS_EVERY: Duration = Duration::from_millis(500);

/// What the image installs for Windows machines at `path`, from the first
/// of `$XDG_DATA_DIRS` that has it.
fn shipped(path: &str) -> Option<PathBuf> {
    let folders = std::env::var("XDG_DATA_DIRS")
        .ok()
        .filter(|folders| !folders.is_empty())
        .unwrap_or_else(|| "/usr/local/share:/usr/share".to_owned());
    folders
        .split(':')
        .map(|folder| Path::new(folder).join(path))
        .find(|path| path.exists())
}

/// The Windows discs downloaded earlier in `language`.
fn cached(cache: &Path, language: &str) -> Vec<PathBuf> {
    let language = format!("_{}_", language.to_lowercase());
    let Ok(entries) = std::fs::read_dir(cache) else {
        return Vec::new();
    };
    let mut discs: Vec<PathBuf> = entries
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            name.starts_with("Windows11_") && name.ends_with(".iso") && name.contains(&language)
        })
        .collect();
    discs.sort();
    discs
}

/// Windows from Microsoft, keeping only the newest disc in the cache, or
/// the newest one kept when Microsoft doesn't hand one out.
async fn windows_disc(
    hub: &Hub,
    chosen: Option<String>,
    regional: &regional::Regional,
    progress: Progress,
) -> Result<PathBuf> {
    if let Some(disc) = chosen {
        progress.skip(0);
        return Ok(PathBuf::from(disc));
    }
    let cache = hub.paths.cache();
    match microsoft::find(regional.download).await {
        Ok(disc) => {
            let target = cache.join(&disc.name);
            download::fetch(hub, disc.url, &target, None, progress, 0).await?;
            for older in cached(cache, &regional.language) {
                if older != target {
                    files::remove_file(&older)?;
                }
            }
            Ok(target)
        }
        Err(error) => {
            progress.skip(0);
            cached(cache, &regional.language).pop().ok_or(error)
        }
    }
}

async fn prepared(hub: &Arc<Hub>, id: &str) -> Result<()> {
    let config = hub.config(id)?;
    let account = config
        .account
        .clone()
        .context("The machine has no account")?;
    std::fs::create_dir_all(hub.paths.cache())?;
    let guest = shipped(GUEST).context("Windows' guest agent isn't installed")?;
    let graphics = (config.graphics == Graphics::Accelerated)
        .then(|| shipped(GRAPHICS).context("Windows' 3D graphics driver isn't installed"))
        .transpose()?;
    let regional = regional::host().await;
    step(hub, id, Step::Downloading, Some(0.0));
    let progress = {
        let hub = hub.clone();
        let id = id.to_owned();
        Progress::new(3, move |fraction| {
            step(&hub, &id, Step::Downloading, Some(fraction))
        })
    };
    let (windows, virtio, ivshmem) = tokio::try_join!(
        windows_disc(hub, config.disc.clone(), &regional, progress.clone()),
        virtio::fetch(hub, progress.clone(), 1),
        ivshmem::fetch(hub, progress, 2),
    )?;
    step(hub, id, Step::Installing, None);
    let folder = hub.paths.machine(id);
    let answers = unattend::answer_file(&unattend::Answers {
        regional: &regional,
        user: &account.user,
        display_name: &crate::host::real_name().unwrap_or_else(|| account.user.clone()),
        password: &account.password,
        computer: &unattend::computer_name(&config.name),
    });
    medium::build(
        &folder.join(MEDIUM),
        Medium {
            answers,
            virtio: &virtio,
            ivshmem: &ivshmem,
            guest: &guest,
            graphics: graphics.as_deref(),
        },
    )
    .await?;
    qemu::blank(&folder.join(DISK), config.disk_gb).await?;
    std::fs::copy(
        args::vars_template(&hub.host, &config),
        args::vars_file(&folder, &hub.host),
    )?;
    hub.save(id, |config| {
        config.disc = Some(windows.to_string_lossy().into_owned())
    })
}

/// The account a new Windows machine signs in with: named after yours.
pub fn account() -> Account {
    let login = std::env::var("USER").unwrap_or_default();
    Account {
        user: unattend::user_name(&login),
        password: crate::luft::install::password(),
    }
}

/// Downloads what a Windows machine installs from, then starts it so it
/// installs itself. Deleting the machine stops the download.
pub async fn prepare(hub: Arc<Hub>, id: String) {
    let outcome = tokio::select! {
        outcome = prepared(&hub, &id) => outcome,
        () = hub.deleted(&id) => return,
    };
    let failed = outcome.is_err();
    hub.update(&id, |entry| {
        entry.state = State::Off;
        entry.preparing = None;
        entry.problem = outcome.err().map(|error| format!("{error:#}"));
        entry.prepared.send_replace(true);
    })
    .await;
    if !failed {
        let _ = lifecycle::start(&hub, &id).await;
    }
}

/// Presses a key while the machine starts from the Windows disc, which
/// waits for one before it starts Windows Setup.
pub async fn press_to_start(run: Arc<Run>) {
    let (down, up) = input::chord(&["ret".to_owned()]);
    let until = tokio::time::Instant::now() + PRESS_FOR;
    while tokio::time::Instant::now() < until && *run.alive.borrow() {
        let _ = run.input(down.clone()).await;
        let _ = run.input(up.clone()).await;
        tokio::time::sleep(PRESS_EVERY).await;
    }
}

/// Windows installed itself once its guest agent answered: the discs go.
pub async fn installed(hub: &Arc<Hub>, id: &str) {
    let saved = hub.save(id, |config| {
        config.installing = false;
        config.disc = None;
    });
    if saved.is_ok() {
        let _ = files::remove_file(&hub.paths.machine(id).join(MEDIUM));
        hub.update(id, |entry| entry.preparing = None).await;
    }
}
