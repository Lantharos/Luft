use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::SystemTime;

use luft_dbus::runtime::block_on;
use luft_dbus::secrets;
use luft_software::http::{self, offline};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::AUTH;
use crate::store::device;
use crate::store::signed;

const APP_ID: &str = "com.lantharos.schelf";
const SECRET: &str = "schelf.store";

/// A session as last read, with when its account was signed in, which the
/// app and the `schelf` command each do for both.
struct Held {
    token: String,
    since: SystemTime,
}

static SESSION: Mutex<Option<Held>> = Mutex::new(None);

/// Who is signed in to schelf.store on this computer.
#[derive(Serialize, Deserialize, Clone, PartialEq, Type)]
pub struct Account {
    pub email: String,
    pub name: String,
}

#[derive(Deserialize)]
struct Signed {
    user: Account,
}

fn path() -> PathBuf {
    device::folder().join("account.json")
}

fn slot() -> std::sync::MutexGuard<'static, Option<Held>> {
    SESSION
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn since() -> Option<SystemTime> {
    path().metadata().ok()?.modified().ok()
}

pub fn account() -> Option<Account> {
    serde_json::from_slice(&fs::read(path()).ok()?).ok()
}

/// The session schelf.store gave this computer, which only Luft Keyring
/// keeps. None when nobody is signed in.
pub fn token() -> Result<Option<String>, String> {
    let (Some(_), Some(since)) = (account(), since()) else {
        return Ok(None);
    };
    let mut slot = slot();
    if let Some(held) = slot.as_ref().filter(|held| held.since == since) {
        return Ok(Some(held.token.clone()));
    }
    let token = block_on(secrets::load(APP_ID, SECRET))?
        .map(|bytes| String::from_utf8(bytes).map_err(|error| error.to_string()))
        .transpose()?;
    *slot = token.clone().map(|token| Held { token, since });
    Ok(token)
}

pub fn keep(token: &str, account: &Account) -> Result<(), String> {
    block_on(secrets::store(APP_ID, SECRET, token.as_bytes()))?;
    let text = serde_json::to_vec_pretty(account).map_err(|error| error.to_string())?;
    crate::disk::replace(&path(), &text).map_err(|error| error.to_string())
}

pub fn forget() -> Result<(), String> {
    *slot() = None;
    super::remove(&path())?;
    block_on(secrets::delete(APP_ID, SECRET)).map(drop)
}

fn answer<T: DeserializeOwned>(
    response: Result<ureq::http::Response<ureq::Body>, ureq::Error>,
) -> Result<T, String> {
    let response = response.map_err(signed::refused)?;
    serde_json::from_str(&http::read(response)?).map_err(|_| offline())
}

fn bearer(token: &str) -> String {
    format!("Bearer {token}")
}

/// What schelf.store answers at `url` to `token`.
pub fn get<T: DeserializeOwned>(url: &str, token: &str) -> Result<T, String> {
    answer(
        http::agent(url)
            .get(url)
            .header("authorization", bearer(token))
            .call(),
    )
}

/// Who `token` signs in, or None when schelf.store doesn't take it.
pub fn whose(token: &str) -> Result<Option<Account>, String> {
    let signed: Option<Signed> = get(&format!("{AUTH}get-session"), token)?;
    Ok(signed.map(|signed| signed.user))
}

/// Ends the session on schelf.store too, when it can be reached.
pub fn end(token: &str) {
    let _ = http::agent(AUTH)
        .post(format!("{AUTH}sign-out"))
        .header("authorization", bearer(token))
        .content_type("application/json")
        .send("{}");
}
