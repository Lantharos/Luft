use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use luft_policy::{Policy, Shown};
use serde_json::json;

use crate::account::Account;

const POLICY: &str = "/run/luft/kiosk/browser";
const POLICY_FILE: &str = "luft.json";
const MANAGED: &str = "/etc/chromium/policies/managed";
const UNITS: &str = "/run/systemd/system";
const DROP_IN: &str = "luft-kiosk-browser.conf";

/// The browser's managed policy for a web kiosk: only its site, and nothing to download or
/// look into.
fn limits(site: &str) -> serde_json::Value {
    json!({
        "URLBlocklist": ["*"],
        "URLAllowlist": [site],
        "DownloadRestrictions": 3,
        "DeveloperToolsAvailability": 2,
        "BrowserSignin": 0,
        "PasswordManagerEnabled": false,
    })
}

/// What the kiosk account's systemd shows every program of the account in place of the
/// system's browser policy.
fn drop_in() -> String {
    format!("[Service]\nBindReadOnlyPaths={POLICY}:{MANAGED}\n")
}

fn drop_in_folder(uid: u32) -> PathBuf {
    Path::new(UNITS).join(format!("user@{uid}.service.d"))
}

fn kept_for() -> Vec<u32> {
    fs::read_dir(UNITS)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().join(DROP_IN).exists())
        .filter_map(|entry| {
            entry
                .file_name()
                .to_str()?
                .strip_prefix("user@")?
                .strip_suffix(".service.d")?
                .parse()
                .ok()
        })
        .collect()
}

fn replace(path: &Path, text: &str) -> Result<bool> {
    if fs::read_to_string(path).is_ok_and(|current| current == text) {
        return Ok(false);
    }
    let folder = path.parent().expect("a file in a folder");
    fs::create_dir_all(folder).with_context(|| format!("Making {}", folder.display()))?;
    let staged = path.with_extension("new");
    fs::write(&staged, text).with_context(|| format!("Writing {}", staged.display()))?;
    fs::rename(&staged, path).with_context(|| format!("Replacing {}", path.display()))?;
    Ok(true)
}

fn remove(path: &Path) -> Result<bool> {
    match fs::remove_file(path) {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error).with_context(|| format!("Removing {}", path.display())),
    }
}

/// Gives a web kiosk's account a browser policy of its own, which its systemd binds over the
/// system's, read-only, for every program the account runs. Other accounts keep the browser
/// as it is. Returns whether systemd has to read its units again.
pub fn apply(policy: &Policy) -> Result<bool> {
    let web = match policy.kiosk.running() {
        Some((name, Shown::Site(site))) => Account::named(name).map(|account| (account.uid, site)),
        _ => None,
    };
    let file = Path::new(POLICY).join(POLICY_FILE);
    let mut changed = false;
    for uid in kept_for() {
        if web.is_none_or(|(kiosk, _)| kiosk != uid) {
            changed |= remove(&drop_in_folder(uid).join(DROP_IN))?;
        }
    }
    match web {
        Some((uid, site)) => {
            replace(&file, &limits(site).to_string())?;
            changed |= replace(&drop_in_folder(uid).join(DROP_IN), &drop_in())?;
        }
        None => {
            remove(&file)?;
        }
    }
    Ok(changed)
}
