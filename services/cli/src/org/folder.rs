use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use luft_organization::{Computer, Enrollment, Key, Release, STICK_ENROLLMENT};
use serde::Deserialize;
use serde_json::json;
use toml::Value;

use super::refused;
use crate::failure::{Failure, Outcome};
use crate::output::Output;

const SETTINGS: &str = "organization.toml";
const POLICY: &str = "policy.toml";
const KEY: &str = "signing.key";
const PREVIOUS: &str = "previous.key";
const ENROLLMENT: &str = "enrollment.toml";
const RELEASES: &str = "releases";
const EVERY_COMPUTER: &str = "all";
const STICKS: &str = "/run/media";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Settings {
    address: String,
}

fn read(path: &Path) -> Outcome<String> {
    fs::read_to_string(path)
        .map_err(|error| Failure::failed(format!("Couldn't read {}: {error}", path.display())))
}

fn write(path: &Path, text: &str, mode: u32) -> Outcome {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(mode)
        .open(path)
        .map_err(|error| Failure::failed(format!("Couldn't write {}: {error}", path.display())))?;
    Ok(file.write_all(text.as_bytes())?)
}

fn replace(path: &Path, text: &str) -> Outcome {
    if path.exists() {
        fs::remove_file(path)?;
    }
    write(path, text, 0o644)
}

fn folder_name(name: &str) -> String {
    name.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

pub fn new(name: &str, address: &str, folder: Option<PathBuf>, output: Output) -> Outcome {
    let address = luft_organization::address(address).map_err(refused)?;
    let folder = folder.unwrap_or_else(|| PathBuf::from(folder_name(name)));
    fs::create_dir(&folder)
        .map_err(|error| Failure::failed(format!("Couldn't make {}: {error}", folder.display())))?;
    let key = Key::generate();
    write(&folder.join(KEY), &key.text(), 0o600)?;
    write(
        &folder.join(SETTINGS),
        &format!("address = {}\n", Value::from(address.as_str())),
        0o644,
    )?;
    write(
        &folder.join(POLICY),
        &format!(
            "[organization]\nname = {}\n\n# The policy every computer that joins follows: https://docs.luft.computer/organizations/policy/\n",
            Value::from(name)
        ),
        0o644,
    )?;
    write(
        &folder.join(".gitignore"),
        &format!("{KEY}\n{PREVIOUS}\n"),
        0o644,
    )?;
    let id = key.public().id();
    output.show(
        &json!({ "folder": folder, "address": address, "key": id }),
        || {
            format!(
                "Made {folder}, with your key {id} in {folder}/{KEY}.\nKeep {KEY} safe and secret: whoever has it decides for every computer that joins.\nWrite the policy in {folder}/{POLICY}, then run luft org sign --folder {folder}.",
                folder = folder.display()
            )
        },
    )
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("the clock is past 1970")
        .as_secs()
}

fn next_serial(folder: &Path) -> u64 {
    let signed = fs::read_to_string(folder.join(ENROLLMENT))
        .ok()
        .and_then(|text| Enrollment::read(&text).ok())
        .map_or(0, |enrollment| enrollment.serial);
    now().max(signed + 1)
}

fn key_in(path: &Path) -> Outcome<Key> {
    Key::read(&read(path)?)
        .ok_or_else(|| Failure::invalid(format!("{} doesn't hold a signing key.", path.display())))
}

fn key(folder: &Path) -> Outcome<Key> {
    key_in(&folder.join(KEY))
}

/// The file signed again with the key before the last rotation while the folder keeps it, so
/// computers that haven't taken the new key yet still follow.
fn signed_for_everyone(folder: &Path, file: String) -> Outcome<String> {
    let previous = folder.join(PREVIOUS);
    if !previous.exists() {
        return Ok(file);
    }
    Ok(key_in(&previous)?.sign(&file))
}

pub fn sign(folder: &Path, release: Option<String>, output: Output) -> Outcome {
    let key = key(folder)?;
    let serial = next_serial(folder);
    let Some(computer) = release else {
        let (path, enrollment) = sign_enrollment(folder, &key, serial)?;
        return output.show(
            &json!({ "enrollment": path, "serial": serial, "address": enrollment.address }),
            || {
                format!(
                    "Signed {} for {}, serial {serial}.\nPut it at {} for computers that joined, and on a USB stick with luft org stick for new ones.",
                    path.display(),
                    enrollment.name,
                    enrollment.address
                )
            },
        );
    };
    let release = Release {
        computer: if computer == EVERY_COMPUTER {
            Computer::Every
        } else {
            Computer::One(computer.clone())
        },
        serial,
    };
    let releases = folder.join(RELEASES);
    fs::create_dir_all(&releases)?;
    let path = releases.join(format!("{computer}.toml"));
    replace(&path, &signed_for_everyone(folder, release.sign(&key))?)?;
    output.show(&json!({ "release": path, "serial": serial }), || {
        format!(
            "Signed {}. Hand it to the computer, or put it at your address for every computer to find, before you sign newer policy.",
            path.display()
        )
    })
}

fn sign_enrollment(folder: &Path, key: &Key, serial: u64) -> Outcome<(PathBuf, Enrollment)> {
    let settings: Settings = toml::from_str(&read(&folder.join(SETTINGS))?)
        .map_err(|error| Failure::invalid(format!("{SETTINGS}: {error}")))?;
    let policy = read(&folder.join(POLICY))?;
    let text = signed_for_everyone(
        folder,
        Enrollment::sign(key, &settings.address, serial, &policy),
    )?;
    let enrollment = Enrollment::read(&text).map_err(refused)?;
    let path = folder.join(ENROLLMENT);
    replace(&path, &text)?;
    Ok((path, enrollment))
}

fn ignore(folder: &Path, name: &str) -> Outcome {
    let path = folder.join(".gitignore");
    let ignored = fs::read_to_string(&path).unwrap_or_default();
    if ignored.lines().any(|line| line == name) {
        return Ok(());
    }
    let mut file = OpenOptions::new().append(true).create(true).open(&path)?;
    Ok(file.write_all(format!("{name}\n").as_bytes())?)
}

/// Makes a new key for the folder and signs its policy with it, signed again with the old
/// key, which the folder keeps in previous.key until every computer took the new one.
pub fn rotate(folder: &Path, output: Output) -> Outcome {
    let old = key(folder)?;
    let previous = folder.join(PREVIOUS);
    if previous.exists() {
        return Err(Failure::invalid(format!(
            "{} still holds the key before the last rotation. Delete it once luft org shows key {} on every computer, then rotate again.",
            previous.display(),
            old.public().id()
        )));
    }
    let new = Key::generate();
    ignore(folder, PREVIOUS)?;
    write(&previous, &old.text(), 0o600)?;
    let key = folder.join(KEY);
    fs::remove_file(&key)?;
    write(&key, &new.text(), 0o600)?;
    let (path, enrollment) = sign_enrollment(folder, &new, next_serial(folder))?;
    let id = new.public().id();
    output.show(
        &json!({ "enrollment": path, "key": id, "previous": previous }),
        || {
            format!(
                "Your new key is {id}, in {key}, and the old one is in {previous}.\nPut {path} at {address}: computers take the new key from it and refuse files signed only with the old one from then on.\nUntil you delete {previous}, luft org sign signs with both keys, so computers that haven't fetched yet still follow. Delete it once luft org shows key {id} on every computer.",
                key = key.display(),
                previous = previous.display(),
                path = path.display(),
                address = enrollment.address
            )
        },
    )
}

fn only_stick() -> Outcome<PathBuf> {
    let user = std::env::var("USER").unwrap_or_default();
    let sticks: Vec<PathBuf> = fs::read_dir(Path::new(STICKS).join(user))
        .map(|entries| entries.flatten().map(|entry| entry.path()).collect())
        .unwrap_or_default();
    match sticks.as_slice() {
        [stick] => Ok(stick.clone()),
        [] => Err(Failure::unavailable("No USB stick is plugged in.")),
        _ => Err(Failure::invalid(format!(
            "Several drives are plugged in; name one of them:\n{}",
            sticks
                .iter()
                .map(|stick| format!("  {}", stick.display()))
                .collect::<Vec<_>>()
                .join("\n")
        ))),
    }
}

pub fn stick(folder: &Path, drive: Option<PathBuf>, output: Output) -> Outcome {
    let text = read(&folder.join(ENROLLMENT))?;
    let name = Enrollment::read(&text).map_err(refused)?.name;
    let drive = match drive {
        Some(drive) => drive,
        None => only_stick()?,
    };
    let path = drive.join(STICK_ENROLLMENT);
    replace(&path, &text)?;
    fs::File::open(&path)?.sync_all()?;
    output.show(&json!({ "stick": path }), || {
        format!("Computers that find this stick in Setup or Settings offer to join {name}.")
    })
}
