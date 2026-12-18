use std::collections::BTreeSet;
use std::fs;
use std::time::Duration;

use anyhow::{Context, Result};
use luft_policy::{KIOSK_APPLIED, KIOSK_UNLOCKED};

const APPLYING: Duration = Duration::from_secs(2);
const LOOK_EVERY: Duration = Duration::from_millis(10);

fn read() -> BTreeSet<u32> {
    fs::read_to_string(KIOSK_UNLOCKED)
        .unwrap_or_default()
        .lines()
        .filter_map(|line| line.trim().parse().ok())
        .collect()
}

/// Lists `uids` for appguard and waits a moment for it to apply them, so a program started
/// right after runs under the new list.
async fn write(uids: &BTreeSet<u32>) -> Result<()> {
    let text: String = uids.iter().map(|uid| format!("{uid}\n")).collect();
    let staged = format!("{KIOSK_UNLOCKED}.new");
    fs::write(&staged, &text).with_context(|| format!("Writing {staged}"))?;
    fs::rename(&staged, KIOSK_UNLOCKED).with_context(|| format!("Replacing {KIOSK_UNLOCKED}"))?;
    let deadline = tokio::time::Instant::now() + APPLYING;
    while fs::read_to_string(KIOSK_APPLIED).ok().as_deref() != Some(text.as_str()) {
        if tokio::time::Instant::now() >= deadline {
            eprintln!("appguard didn't apply the unlocked accounts in time");
            break;
        }
        tokio::time::sleep(LOOK_EVERY).await;
    }
    Ok(())
}

pub fn any() -> bool {
    !read().is_empty()
}

static WRITING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Lets `uid` run every app until it's locked again.
pub async fn unlock(uid: u32) -> Result<()> {
    let _held = WRITING.lock().await;
    let mut uids = read();
    if uids.insert(uid) {
        write(&uids).await?;
    }
    Ok(())
}

pub async fn lock(uid: u32) -> Result<()> {
    let _held = WRITING.lock().await;
    let mut uids = read();
    if uids.remove(&uid) {
        write(&uids).await?;
    }
    Ok(())
}
