use std::env;
use std::ffi::{OsStr, OsString};
use std::io::IoSlice;
use std::os::fd::{AsFd, OwnedFd};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::time::Duration;

use gio::prelude::*;
use rustix::net::{SendAncillaryBuffer, SendAncillaryMessage, SendFlags, sendmsg};

use super::picker::{Placed, Source};

const INSTALLED: &str = "/usr/libexec/kestrel-screencast";
const DEVELOPMENT: &str = "LUFT_PORTAL_SCREENCAST";

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum CursorMode {
    Hidden,
    Embedded,
    Metadata,
}

fn program() -> OsString {
    env::var_os(DEVELOPMENT).unwrap_or_else(|| INSTALLED.into())
}

fn target(source: &Source) -> Vec<OsString> {
    match source {
        Source::Display(name) => vec!["--output".into(), name.into()],
        Source::Window { identifier, .. } => vec!["--window".into(), identifier.into()],
        Source::Remembered { app_id, title } => {
            vec!["--app-window".into(), app_id.into(), title.into()]
        }
    }
}

fn spawn(
    launcher: &gio::SubprocessLauncher,
    command: &[OsString],
) -> anyhow::Result<gio::Subprocess> {
    let arguments: Vec<&OsStr> = command.iter().map(OsString::as_os_str).collect();
    Ok(launcher.spawn(&arguments)?)
}

async fn first_line(process: &gio::Subprocess) -> anyhow::Result<String> {
    let stdout = process
        .stdout_pipe()
        .ok_or_else(|| anyhow::anyhow!("kestrel-screencast has no output"))?;
    gio::DataInputStream::new(&stdout)
        .read_line_utf8_future(gio::glib::Priority::DEFAULT)
        .await?
        .map(String::from)
        .ok_or_else(|| anyhow::anyhow!("kestrel-screencast stopped before it was ready"))
}

pub struct Stream {
    pub process: gio::Subprocess,
    pub source: Source,
    pub node: u32,
    pub serial: u64,
    pub size: (i32, i32),
    pub mapping_id: String,
}

impl Stream {
    pub async fn start(source: Source, cursor: CursorMode) -> anyhow::Result<Self> {
        let cursor = match cursor {
            CursorMode::Hidden => None,
            CursorMode::Embedded => Some("--cursor"),
            CursorMode::Metadata => Some("--cursor-metadata"),
        };
        let command: Vec<OsString> = std::iter::once(program())
            .chain(target(&source))
            .chain(cursor.map(OsString::from))
            .chain(std::iter::once("stream".into()))
            .collect();
        let process = spawn(
            &gio::SubprocessLauncher::new(gio::SubprocessFlags::STDOUT_PIPE),
            &command,
        )?;
        let line = first_line(&process).await?;
        let mut words = line.split_whitespace();
        let mut number = || words.next().and_then(|word| word.parse::<u64>().ok());
        let (Some(node), Some(serial), Some(width), Some(height)) =
            (number(), number(), number(), number())
        else {
            anyhow::bail!("kestrel-screencast said {line:?}");
        };
        let mapping_id = words.collect::<Vec<_>>().join(" ");
        Ok(Self {
            process,
            source,
            node: node as u32,
            serial,
            size: (width as i32, height as i32),
            mapping_id,
        })
    }

    pub fn shown(&self) -> Source {
        match (self.mapping_id.strip_prefix("window:"), &self.source) {
            (
                Some(identifier),
                Source::Window { app_id, title, .. } | Source::Remembered { app_id, title },
            ) => Source::Window {
                identifier: identifier.to_owned(),
                app_id: app_id.clone(),
                title: title.clone(),
            },
            _ => self.source.clone(),
        }
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        self.process.force_exit();
    }
}

pub struct RemoteInput {
    pub process: gio::Subprocess,
    control: UnixStream,
}

impl RemoteInput {
    pub async fn start(sources: &[Source]) -> anyhow::Result<Self> {
        let (control, theirs) = UnixStream::pair()?;
        let launcher = gio::SubprocessLauncher::new(gio::SubprocessFlags::STDOUT_PIPE);
        launcher.take_stdin_fd(Some(OwnedFd::from(theirs)));
        let command: Vec<OsString> = std::iter::once(program())
            .chain(sources.iter().flat_map(target))
            .chain(std::iter::once("remote".into()))
            .collect();
        let process = spawn(&launcher, &command)?;
        let line = first_line(&process).await?;
        anyhow::ensure!(line == "ready", "kestrel-screencast said {line:?}");
        Ok(Self { process, control })
    }

    pub fn connect(&self, devices: u32) -> anyhow::Result<OwnedFd> {
        let (ours, theirs) = UnixStream::pair()?;
        let mut space = [std::mem::MaybeUninit::uninit(); rustix::cmsg_space!(ScmRights(1))];
        let mut ancillary = SendAncillaryBuffer::new(&mut space);
        let sockets = [theirs.as_fd()];
        ancillary.push(SendAncillaryMessage::ScmRights(&sockets));
        sendmsg(
            &self.control,
            &[IoSlice::new(&[devices as u8])],
            &mut ancillary,
            SendFlags::empty(),
        )?;
        Ok(OwnedFd::from(ours))
    }
}

impl Drop for RemoteInput {
    fn drop(&mut self) {
        self.process.force_exit();
    }
}

pub async fn screenshot(
    source: Option<&Source>,
    path: &Path,
    quick: bool,
) -> anyhow::Result<Vec<Placed>> {
    let command: Vec<OsString> = std::iter::once(program())
        .chain(source.map(target).unwrap_or_default())
        .chain(["screenshot".into()])
        .chain(quick.then(|| "--quick".into()))
        .chain([path.as_os_str().to_owned()])
        .collect();
    let process = spawn(
        &gio::SubprocessLauncher::new(gio::SubprocessFlags::STDOUT_PIPE),
        &command,
    )?;
    let (stdout, _) = process.communicate_utf8_future(None).await?;
    anyhow::ensure!(
        process.is_successful(),
        "kestrel-screencast couldn't take it"
    );
    Ok(stdout
        .as_deref()
        .unwrap_or_default()
        .lines()
        .filter_map(placed)
        .collect())
}

fn placed(line: &str) -> Option<Placed> {
    let mut words = line.split_whitespace();
    let name = words.next()?.to_owned();
    let mut number = || words.next()?.parse().ok();
    Some(Placed {
        name,
        rect: (number()?, number()?, number()?, number()?),
    })
}

/// How long a picture an app asked for stays for it to read.
const KEPT: Duration = Duration::from_secs(24 * 60 * 60);

fn screenshot_folder() -> PathBuf {
    gio::glib::user_cache_dir()
        .join("luft-portal")
        .join("screenshots")
}

pub fn prune_screenshots() {
    let Ok(entries) = std::fs::read_dir(screenshot_folder()) else {
        return;
    };
    for entry in entries.flatten() {
        let old = entry
            .metadata()
            .and_then(|metadata| metadata.modified())
            .is_ok_and(|taken| taken.elapsed().is_ok_and(|age| age > KEPT));
        if old && let Err(error) = std::fs::remove_file(entry.path()) {
            eprintln!("luft-portal: couldn't remove an old screenshot: {error}");
        }
    }
}

pub fn screenshot_path() -> anyhow::Result<PathBuf> {
    prune_screenshots();
    let folder = screenshot_folder();
    std::fs::create_dir_all(&folder)?;
    let now = gio::glib::DateTime::now_local()?;
    let taken = now.format("%Y-%m-%d %H-%M-%S")?;
    Ok(folder.join(format!("{taken} {}.png", random())))
}

/// Where a picture goes that only picking a color from it needs.
pub fn picked_path() -> PathBuf {
    gio::glib::user_runtime_dir().join(format!("luft-pick-{}.png", random()))
}

fn random() -> String {
    gio::glib::uuid_string_random().chars().take(8).collect()
}
