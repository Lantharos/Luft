//! Downloading discs into the cache: one at a time each, picked up where
//! they stopped while the server still has the same file, checked against
//! their checksum when there is one, and only kept once complete.

use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};
use ureq::Body;
use ureq::http::Response;

use crate::files;
use crate::hub::Hub;

const CHUNK: usize = 1 << 20;
const CONNECT_WITHIN: Duration = Duration::from_secs(30);
const READ_WITHIN: Duration = Duration::from_secs(30);

pub fn agent() -> &'static ureq::Agent {
    static AGENT: LazyLock<ureq::Agent> = LazyLock::new(|| {
        ureq::Agent::config_builder()
            .timeout_connect(Some(CONNECT_WITHIN))
            .timeout_per_read(Some(READ_WITHIN))
            .http_status_as_error(false)
            .user_agent("Luft")
            .tls_config(luft_tls::ureq(luft_tls::Peer::Anyone))
            .build()
            .into()
    });
    &AGENT
}

/// How far several downloads running at once have come together.
#[derive(Clone)]
pub struct Progress {
    parts: Arc<Mutex<Vec<(u64, u64)>>>,
    report: Arc<dyn Fn(f64) + Send + Sync>,
}

impl Progress {
    pub fn new(parts: usize, report: impl Fn(f64) + Send + Sync + 'static) -> Self {
        Self {
            parts: Arc::new(Mutex::new(vec![(0, 0); parts])),
            report: Arc::new(report),
        }
    }

    /// Leaves out a part that turned out to need no download.
    pub fn skip(&self, part: usize) {
        self.set(part, 1, 1);
    }

    fn set(&self, part: usize, done: u64, total: u64) {
        let fraction = {
            let mut parts = self.parts.lock().unwrap();
            let before = parts[part].0 * 100 / parts[part].1.max(1);
            parts[part] = (done, total);
            let unknown = parts.iter().any(|(_, total)| *total == 0);
            if unknown || (done * 100 / total.max(1) == before && done != total) {
                return;
            }
            let (done, total) = parts.iter().fold((0, 0), |(done, total), part| {
                (done + part.0, total + part.1)
            });
            done as f64 / total.max(1) as f64
        };
        (self.report)(fraction);
    }
}

fn hash_of(file: &mut File, hasher: &mut Sha256) -> Result<()> {
    let mut buffer = vec![0; CHUNK];
    loop {
        let count = file.read(&mut buffer)?;
        if count == 0 {
            return Ok(());
        }
        hasher.update(&buffer[..count]);
    }
}

/// Stops a download once whoever waited for it is gone.
struct Wanted(Arc<AtomicBool>);

impl Drop for Wanted {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Relaxed);
    }
}

/// Asks for a file, or for the rest of it when `had` bytes of the version
/// called `etag` are here already.
fn ask(url: &str, had: Option<(u64, String)>) -> Result<Response<Body>> {
    let mut asking = agent().get(url);
    if let Some((had, etag)) = had {
        asking = asking
            .header("Range", format!("bytes={had}-"))
            .header("If-Range", etag);
    }
    asking
        .call()
        .with_context(|| format!("{} didn't answer", host(url)))
}

fn fetch_blocking(
    url: &str,
    target: &Path,
    sha256: Option<&str>,
    wanted: &AtomicBool,
    progress: &Progress,
    part: usize,
) -> Result<()> {
    let partial = target.with_extension("partial");
    let version = target.with_extension("etag");
    let mut file = OpenOptions::new()
        .read(true)
        .append(true)
        .create(true)
        .open(&partial)
        .with_context(|| format!("writing {}", partial.display()))?;
    let mut hasher = Sha256::new();
    if sha256.is_some() {
        hash_of(&mut file, &mut hasher)?;
    }
    let mut done = file.metadata()?.len();
    let had = fs::read_to_string(&version).ok().filter(|_| done > 0);
    let mut answer = ask(url, had.map(|etag| (done, etag)))?;
    if answer.status() == 416 {
        answer = ask(url, None)?;
    }
    match answer.status().as_u16() {
        206 => {}
        200 => {
            file.set_len(0)?;
            hasher = Sha256::new();
            done = 0;
            match answer.headers().get("ETag") {
                Some(etag) => fs::write(&version, etag.as_bytes())?,
                None => files::remove_file(&version)?,
            }
        }
        status => bail!("{} answered {status}", host(url)),
    }
    let total = done + answer.body().content_length().unwrap_or(0);
    let mut body = answer.body_mut().with_config().limit(u64::MAX).reader();
    let mut buffer = vec![0; CHUNK];
    loop {
        if !wanted.load(Ordering::Relaxed) {
            bail!("Nobody waits for the download from {} anymore", host(url));
        }
        let count = body
            .read(&mut buffer)
            .with_context(|| format!("The download from {} stopped", host(url)))?;
        if count == 0 {
            break;
        }
        file.write_all(&buffer[..count])?;
        hasher.update(&buffer[..count]);
        done += count as u64;
        progress.set(part, done, total.max(done));
    }
    file.sync_all()?;
    if let Some(expected) = sha256 {
        let found: String = hasher
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        if found != expected {
            fs::remove_file(&partial)?;
            files::remove_file(&version)?;
            bail!("The download from {} was damaged on the way", host(url));
        }
    }
    fs::rename(&partial, target).with_context(|| format!("keeping {}", target.display()))?;
    files::remove_file(&version)
}

fn host(url: &str) -> &str {
    url.split("://")
        .nth(1)
        .and_then(|rest| rest.split('/').next())
        .unwrap_or(url)
}

/// Downloads `url` to `target` unless it's there already, after whoever
/// downloads it at the moment. Dropping it stops the download.
pub async fn fetch(
    hub: &Hub,
    url: String,
    target: &Path,
    sha256: Option<&'static str>,
    progress: Progress,
    part: usize,
) -> Result<()> {
    let downloading = hub.building(&target.to_string_lossy()).lock_owned().await;
    if target.exists() {
        let size = fs::metadata(target)?.len();
        progress.set(part, size, size);
        return Ok(());
    }
    let target = target.to_path_buf();
    let wanted = Arc::new(AtomicBool::new(true));
    let _wanted = Wanted(wanted.clone());
    tokio::task::spawn_blocking(move || {
        let _downloading = downloading;
        fetch_blocking(&url, &target, sha256, &wanted, &progress, part)
    })
    .await?
}
