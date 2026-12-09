use std::mem::MaybeUninit;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use rustix::fs::inotify;
use serde_json::Value;

use super::desktop;
use crate::paths::{self, RUNTIME};
use crate::system::firmware::efi;
use crate::system::host::command::Tool;

const WENT_BACK: &str = "LuftBootWentBack";
const NOTICE: &str = "went-back";
const CONFIRMED: &str = "startup-confirmed";

fn confirmed() -> PathBuf {
    Path::new(RUNTIME).join(CONFIRMED)
}

pub fn confirm() -> Result<()> {
    std::fs::create_dir_all(RUNTIME)?;
    std::fs::write(confirmed(), b"").context("Noting that Luft started")
}

pub fn wait_until_confirmed() -> Result<()> {
    let watcher = inotify::init(inotify::CreateFlags::CLOEXEC)?;
    inotify::add_watch(
        &watcher,
        RUNTIME,
        inotify::WatchFlags::CREATE | inotify::WatchFlags::MOVED_TO,
    )?;
    let mut buffer = [MaybeUninit::uninit(); 1024];
    let mut events = inotify::Reader::new(&watcher, &mut buffer);
    while !confirmed().exists() {
        events.next()?;
    }
    Ok(())
}

const SLOTS: [&str; 3] = ["booted", "staged", "rollback"];

pub fn bootc_status() -> Result<Value> {
    Ok(serde_json::from_str(
        &Tool::new("bootc")
            .args(["status", "--format=json"])
            .output()?,
    )?)
}

fn rollback_queued(status: &Value) -> bool {
    status
        .pointer("/status/rollbackQueued")
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

fn version_of(status: &Value, image: &str) -> Option<String> {
    SLOTS
        .iter()
        .filter_map(|slot| status.pointer(&format!("/status/{slot}")))
        .find(|entry| {
            entry
                .pointer("/composefs/verity")
                .and_then(Value::as_str)
                .is_some_and(|verity| !verity.is_empty() && image.contains(verity))
        })?
        .pointer("/image/version")?
        .as_str()
        .map(display)
}

fn display(version: &str) -> String {
    match version.split_once("-nightly.") {
        Some((release, number)) => format!("Luft {release} Nightly {number}"),
        None => format!("Luft {version}"),
    }
}

#[derive(Clone, Copy)]
enum Why {
    DidntStart,
    DesktopStopped,
}

fn notice(version: Option<&str>, why: Why) -> String {
    let update = version.map_or_else(
        || "update".to_owned(),
        |version| format!("update to {version}"),
    );
    let what = match why {
        Why::DidntStart => format!("The {update} didn't start on this computer"),
        Why::DesktopStopped => format!("The desktop kept stopping after the {update}"),
    };
    [
        "title Luft went back to the version you had before",
        &format!("line {what}, so Luft is using the version before it."),
        "line Your files and settings are just as you left them. Settings will offer the next update once it's out.",
        "footer Continuing in {seconds} seconds. Press Enter to continue now.",
        "countdown 20",
    ]
    .join("\n")
}

fn reason() -> Option<(Vec<u8>, Why)> {
    if let Some(image) = efi::luft_variable(WENT_BACK) {
        return Some((image, Why::DidntStart));
    }
    let path = paths::state(desktop::WENT_BACK);
    let image = std::fs::read(&path).ok()?;
    let _ = std::fs::remove_file(path);
    Some((image, Why::DesktopStopped))
}

pub fn went_back() -> Result<()> {
    let Some((image, why)) = reason() else {
        return Ok(());
    };
    let status = bootc_status()?;
    let version = version_of(&status, &String::from_utf8_lossy(&image));
    if rollback_queued(&status) {
        Tool::new("bootc").arg("rollback").status()?;
    }
    let path = std::path::Path::new(RUNTIME).join(NOTICE);
    std::fs::create_dir_all(RUNTIME)?;
    std::fs::write(&path, notice(version.as_deref(), why))?;
    let shown = Tool::new("sushictl")
        .args(["notice", "show"])
        .arg(&path)
        .unhurried()
        .status();
    let _ = std::fs::remove_file(&path);
    if let Err(error) = shown {
        eprintln!("Couldn't explain going back to the version before: {error:#}");
    }
    Ok(())
}
