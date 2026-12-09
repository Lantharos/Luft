use anyhow::{Context, Result};
use serde_json::Value;

use super::started::bootc_status;
use crate::paths::{self, STATE};
use crate::system::host::command::Tool;

const HELD: &str = "desktop-held";
const KEPT: usize = 3;
pub const WENT_BACK: &str = "desktop-went-back";
const GO_BACK: &str = "trustd-go-back.service";

fn booted() -> Result<String> {
    std::fs::read_to_string("/proc/cmdline")?
        .split_whitespace()
        .find_map(|argument| argument.strip_prefix("composefs="))
        .map(str::to_owned)
        .context("This version of Luft didn't start from a composefs image")
}

fn held_versions() -> Vec<String> {
    std::fs::read_to_string(paths::state(HELD))
        .unwrap_or_default()
        .lines()
        .map(str::to_owned)
        .collect()
}

pub fn held() -> Result<()> {
    let booted = booted()?;
    let mut held = held_versions();
    if held.contains(&booted) {
        return Ok(());
    }
    held.push(booted);
    let recent = &held[held.len().saturating_sub(KEPT)..];
    paths::ensure_private(STATE)?;
    paths::write_private(&paths::state(HELD), recent.join("\n").as_bytes())?;
    Ok(())
}

pub fn failed() -> Result<()> {
    if held_versions().contains(&booted()?) {
        return Ok(());
    }
    Tool::new("systemctl")
        .args(["start", "--no-block", GO_BACK])
        .status()
}

fn has_previous(status: &Value) -> bool {
    status
        .pointer("/status/rollback/composefs/verity")
        .and_then(Value::as_str)
        .is_some_and(|verity| !verity.is_empty())
}

pub fn go_back() -> Result<()> {
    let booted = booted()?;
    if held_versions().contains(&booted) || !has_previous(&bootc_status()?) {
        return Ok(());
    }
    paths::ensure_private(STATE)?;
    paths::write_private(&paths::state(WENT_BACK), booted.as_bytes())?;
    Tool::new("bootc").arg("rollback").status()?;
    Tool::new("systemctl").arg("reboot").status()
}
