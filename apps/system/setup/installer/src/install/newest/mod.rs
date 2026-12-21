mod images;
mod layers;
mod layout;
mod lease;
use luft_variant::policy;

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, anyhow};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tokio::time::{interval, timeout};

use crate::config;
use images::{Image, Layer};
use layers::Store;

const DECIDING: Duration = Duration::from_secs(15);
const STALLED: Duration = Duration::from_secs(30);
const LAYERS_AT_ONCE: usize = 4;
const TICK: Duration = Duration::from_millis(500);
const MB: f64 = (1 << 20) as f64;

/// The image bootc installs from: the newest Luft of the stick's channel, when it's newer than
/// the stick's and it all arrived, with the layers they share copied from the stick while the
/// rest downloads; otherwise the stick's own image.
pub fn source(image: &config::Image, root: &Path, work: &Path, progress: impl Fn(f64)) -> String {
    let newest = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(anyhow::Error::from)
        .and_then(|runtime| runtime.block_on(newest(image, root, work, &progress)));
    match newest {
        Ok(Some(layout)) => format!("oci:{}", layout.display()),
        Ok(None) => image.source.clone(),
        Err(error) => {
            eprintln!("Installing the Luft on the stick: {error:#}");
            image.source.clone()
        }
    }
}

async fn newest(
    image: &config::Image,
    root: &Path,
    work: &Path,
    progress: &impl Fn(f64),
) -> Result<Option<PathBuf>> {
    let policy = work.join("policy.json");
    policy::write_strict(&image.target, &policy)?;
    let (registry, manifest, _connection) =
        timeout(DECIDING, Image::in_registry(&image.target, &policy))
            .await
            .map_err(|_| anyhow!("{} didn't answer within {DECIDING:?}", image.target))?
            .with_context(|| format!("{} isn't available", image.target))?;
    let stick = Image::on_stick(&image.source).await?;
    if !registry.follows(&stick) {
        eprintln!(
            "Installing the Luft on the stick: {} is the newest on its channel",
            stick.version()
        );
        return Ok(None);
    }
    let store = layers::open(root)?;
    let started = Instant::now();
    let (stick, registry) = (Arc::new(stick), Arc::new(registry));
    let (shared, missing) = split(&stick.layers, &registry.layers);
    let mut copied = Transfer::start(&store, &stick, shared);
    let mut downloaded = Transfer::start(&store, &registry, missing);
    let finished = both(&mut copied, &mut downloaded, progress).await?;
    let read = |transfer: &Transfer| transfer.read.load(Ordering::Relaxed) as f64 / MB;
    if let Err(error) = finished {
        eprintln!(
            "Installing the Luft on the stick: the download of {} stopped after {:.0} MB: {error:#}",
            registry.version(),
            read(&downloaded)
        );
        return Ok(None);
    }
    layers::describe(&store, &registry)?;
    let folder = work.join("newest");
    layout::write(&folder, &registry, &manifest)?;
    eprintln!(
        "Installing Luft {} instead of the stick's {}: {:.0} MB downloaded, the rest copied from the stick, in {:.0?}",
        registry.version(),
        stick.version(),
        read(&downloaded),
        started.elapsed()
    );
    Ok(Some(folder))
}

/// Which of the stick's layers the newer image has too, and which of its own layers it
/// has to download, each named once.
fn split(stick: &[Layer], newer: &[Layer]) -> (Vec<usize>, Vec<usize>) {
    let (mut shared, mut missing) = (Vec::new(), Vec::new());
    for (at, layer) in newer.iter().enumerate() {
        if newer[..at]
            .iter()
            .any(|earlier| earlier.diff_id == layer.diff_id)
        {
            continue;
        }
        match stick.iter().position(|own| own.diff_id == layer.diff_id) {
            Some(own) => shared.push(own),
            None => missing.push(at),
        }
    }
    (shared, missing)
}

struct Transfer {
    tasks: JoinSet<Result<()>>,
    read: Arc<AtomicU64>,
    total: u64,
}

impl Transfer {
    fn start(store: &Store, image: &Arc<Image>, layers: Vec<usize>) -> Self {
        let read = Arc::new(AtomicU64::new(0));
        let at_once = Arc::new(Semaphore::new(LAYERS_AT_ONCE));
        let total = layers.iter().map(|&at| image.layers[at].size).sum();
        let mut tasks = JoinSet::new();
        for at in layers {
            let (store, image, read, at_once) = (
                Arc::clone(store),
                Arc::clone(image),
                Arc::clone(&read),
                Arc::clone(&at_once),
            );
            tasks.spawn(async move {
                let _turn = at_once.acquire_owned().await?;
                layers::import(&store, &image, &image.layers[at], &read).await
            });
        }
        Self { tasks, read, total }
    }

    fn done(&self) -> f64 {
        match self.total {
            0 => 1.0,
            total => (self.read.load(Ordering::Relaxed) as f64 / total as f64).min(1.0),
        }
    }
}

/// Waits for the stick's layers and the downloaded ones, and says how the download went: it's
/// given up when it fails or stops arriving, while the stick's part still finishes for bootc.
async fn both(
    copied: &mut Transfer,
    downloaded: &mut Transfer,
    progress: &impl Fn(f64),
) -> Result<Result<()>> {
    let mut download = Ok(());
    let mut ticker = interval(TICK);
    let (mut last, mut arrived) = (0, Instant::now());
    while !copied.tasks.is_empty() || (download.is_ok() && !downloaded.tasks.is_empty()) {
        tokio::select! {
            Some(layer) = copied.tasks.join_next() => layer??,
            Some(layer) = downloaded.tasks.join_next(), if download.is_ok() => {
                download = layer.map_err(anyhow::Error::from).and_then(|layer| layer);
            }
            _ = ticker.tick() => {
                let read = downloaded.read.load(Ordering::Relaxed);
                if read != last {
                    (last, arrived) = (read, Instant::now());
                } else if download.is_ok() && !downloaded.tasks.is_empty() && arrived.elapsed() >= STALLED {
                    download = Err(anyhow!("nothing arrived for {STALLED:?}"));
                }
                progress(if download.is_ok() { copied.done().min(downloaded.done()) } else { copied.done() });
            }
        }
        if download.is_err() {
            downloaded.tasks.abort_all();
        }
    }
    Ok(download)
}
