mod ffi;
mod helper;
mod pixels;
mod wire;

use std::fs;
use std::io::{BufReader, Write};
use std::net::IpAddr;
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::time::{Duration, Instant};

pub use helper::run as run_helper;

use super::searching::Lookup;
use super::{Connection, Feed, Progress, ScanError, Scanner, found_sane};
use pixels::Assembly;
use wire::{Frame, Reply, Request};

pub const SANE_HELPER: &str = "--sane-helper";

const PREVIEW_EVERY: Duration = Duration::from_millis(350);

struct Helper {
    child: Child,
    output: BufReader<ChildStdout>,
}

static HELPER: Mutex<Option<Helper>> = Mutex::new(None);
static INPUT: Mutex<Option<ChildStdin>> = Mutex::new(None);
static HELPER_NEEDS_RESTART: AtomicBool = AtomicBool::new(false);
static SCANNING_HELPER_PID: AtomicU32 = AtomicU32::new(0);
static SCAN_GENERATION: AtomicU64 = AtomicU64::new(0);
const STOP_WAIT: Duration = Duration::from_secs(6);

fn config_folder() -> PathBuf {
    luft_app::folders::state(crate::APP_ID).join("sane")
}

fn config_path() -> String {
    let ours = config_folder().to_string_lossy().into_owned();
    let theirs = std::env::var("SANE_CONFIG_DIR").unwrap_or_default();
    format!("{ours}:{theirs}")
}

fn spawn() -> Result<Helper, String> {
    let program = std::env::current_exe().map_err(|error| error.to_string())?;
    let mut child = Command::new(program)
        .arg(SANE_HELPER)
        .env("SANE_CONFIG_DIR", config_path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    *INPUT.lock().expect("helper input lock") = child.stdin.take();
    let output = BufReader::new(child.stdout.take().ok_or("The helper has no output")?);
    Ok(Helper { child, output })
}

fn ask(request: &Request) -> Result<(), String> {
    let mut input = INPUT.lock().expect("helper input lock");
    let input = input.as_mut().ok_or("The SANE helper isn't running")?;
    let mut line = serde_json::to_vec(request).map_err(|error| error.to_string())?;
    line.push(b'\n');
    input.write_all(&line).map_err(|error| error.to_string())
}

fn with_helper<T>(work: impl FnOnce(&mut Helper) -> Result<T, String>) -> Result<T, String> {
    let mut helper = HELPER.lock().expect("helper lock");
    if HELPER_NEEDS_RESTART.swap(false, Ordering::Relaxed)
        && let Some(mut old) = helper.take()
    {
        let _ = old.child.kill();
        let _ = old.child.wait();
    }
    if helper.is_none() {
        *helper = Some(spawn()?);
    }
    let result = work(helper.as_mut().expect("started"));
    if result.is_err()
        && let Some(mut broken) = helper.take()
    {
        let _ = broken.child.kill();
        let _ = broken.child.wait();
    }
    result
}

pub fn start() {
    let lookup = Lookup::begin();
    std::thread::Builder::new()
        .name("sane".into())
        .spawn(move || {
            list();
            drop(lookup);
        })
        .expect("a thread for SANE");
}

fn list() {
    let devices = with_helper(|helper| {
        ask(&Request::List)?;
        match wire::receive(&mut helper.output).map_err(|error| error.to_string())? {
            Frame::Reply(Reply::Devices(devices)) => Ok(devices),
            Frame::Reply(Reply::Failed(error)) => Err(format!("{error:?}")),
            _ => Err("The SANE helper answered something else".into()),
        }
    });
    let Ok(devices) = devices else {
        return;
    };
    found_sane(
        devices
            .into_iter()
            .map(|device| {
                let scanner = Scanner {
                    id: format!("sane:{}", device.name),
                    name: device.title,
                    connection: if device.address.is_some() {
                        Connection::Network
                    } else {
                        Connection::Usb
                    },
                    feeds: device.feeds,
                    identity_changed: false,
                };
                (scanner, device.address)
            })
            .collect(),
    );
}

pub fn look_again(hosts: Vec<IpAddr>) {
    let lines: String = hosts
        .iter()
        .map(|host| format!("bjnp://{host}\n"))
        .collect();
    if fs::create_dir_all(config_folder()).is_err()
        || fs::write(config_folder().join("pixma.conf"), lines).is_err()
    {
        return;
    }
    HELPER_NEEDS_RESTART.store(true, Ordering::Relaxed);
    start();
}

pub fn cancel() {
    let _ = ask(&Request::Cancel);
    let scanning = SCANNING_HELPER_PID.load(Ordering::Acquire);
    let generation = SCAN_GENERATION.load(Ordering::Acquire);
    if scanning == 0 {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(STOP_WAIT);
        if SCAN_GENERATION.load(Ordering::Acquire) == generation
            && SCANNING_HELPER_PID.load(Ordering::Acquire) == scanning
        {
            // SAFETY: kill only signals the helper Flatbed started for this exact scan generation.
            unsafe { libc::kill(scanning as libc::pid_t, libc::SIGKILL) };
        }
    });
}

pub fn scan(
    device: &str,
    feed: Feed,
    colour: bool,
    dpi: u32,
    cancel: &AtomicBool,
    progress: &mut dyn Progress,
) -> Result<(), ScanError> {
    let outcome = with_helper(|helper| {
        SCAN_GENERATION.fetch_add(1, Ordering::AcqRel);
        SCANNING_HELPER_PID.store(helper.child.id(), Ordering::Release);
        let outcome = ask(&Request::Scan {
            device: device.to_owned(),
            feed,
            colour,
            dpi,
        })
        .and_then(|()| receive(helper, cancel, progress));
        SCANNING_HELPER_PID.store(0, Ordering::Release);
        outcome
    });
    match outcome {
        Ok(result) => result,
        Err(_) if cancel.load(Ordering::Relaxed) => Err(ScanError::Cancelled),
        Err(error) => Err(ScanError::Failed(error)),
    }
}

fn receive(
    helper: &mut Helper,
    cancel: &AtomicBool,
    progress: &mut dyn Progress,
) -> Result<Result<(), ScanError>, String> {
    let mut page: Option<Assembly> = None;
    let mut shown = Instant::now();
    let mut lost = None;
    loop {
        match wire::receive(&mut helper.output).map_err(|error| error.to_string())? {
            Frame::Reply(Reply::Page {
                width,
                lines,
                bytes_per_line,
                depth,
                colour,
                dpi,
            }) => {
                page = Some(Assembly::new(
                    width,
                    lines,
                    bytes_per_line,
                    depth,
                    colour,
                    dpi,
                ));
            }
            Frame::Pixels(bytes) => {
                if let Some(page) = page.as_mut() {
                    page.push(&bytes);
                    if shown.elapsed() >= PREVIEW_EVERY && !cancel.load(Ordering::Relaxed) {
                        if let Some(preview) = page.preview() {
                            progress.preview(&preview);
                        }
                        shown = Instant::now();
                    }
                }
            }
            Frame::Reply(Reply::PageDone) => {
                if let Some(page) = page.take()
                    && lost.is_none()
                {
                    let dpi = page.dpi;
                    let kept = page
                        .finish()
                        .ok_or_else(|| "The scanner sent an empty page".to_string())
                        .and_then(|pixels| progress.page_pixels(pixels, dpi));
                    if let Err(error) = kept {
                        ask(&Request::Cancel)?;
                        lost = Some(ScanError::Failed(error));
                    }
                }
            }
            Frame::Reply(Reply::Done) => return Ok(lost.map_or(Ok(()), Err)),
            Frame::Reply(Reply::Failed(error)) => return Ok(Err(lost.unwrap_or(error))),
            Frame::Reply(Reply::Devices(_)) => {}
        }
    }
}
