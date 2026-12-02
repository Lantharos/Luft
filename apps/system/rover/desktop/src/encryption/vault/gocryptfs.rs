//! gocryptfs, which keeps a vault's files encrypted on disk and shows them
//! decrypted through FUSE. Its password is random and never typed: Rover keeps
//! it locked in the vault the way it locks files.

use std::ffi::OsString;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;

use luft_i18n::t;

use crate::l10n::L10N;

const PROGRAM: &str = "gocryptfs";
const UNMOUNT: &str = "fusermount3";
const WRONG_PASSWORD: i32 = 12;
const NOT_EMPTY: i32 = 10;

fn run(options: &[OsString], paths: &[&Path], password: &[u8]) -> Result<(), String> {
    let mut child = Command::new(PROGRAM)
        .args(["-q", "-nosyslog", "-passfile", "/dev/stdin"])
        .args(options)
        .arg("--")
        .args(paths)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| t!(L10N, "rover-vault-missing-gocryptfs"))?;
    let fed = child
        .stdin
        .take()
        .map(|mut stdin| stdin.write_all(password))
        .transpose();
    let status = child.wait().map_err(|error| error.to_string())?;
    fed.map_err(|error| error.to_string())?;
    match status.code() {
        Some(0) => Ok(()),
        Some(WRONG_PASSWORD) => Err(t!(L10N, "rover-vault-damaged")),
        Some(NOT_EMPTY) => Err(t!(L10N, "rover-vault-in-the-way")),
        _ => Err(t!(L10N, "rover-vault-failed")),
    }
}

pub fn init(data: &Path, password: &[u8]) -> Result<(), String> {
    run(&["-init".into()], &[data], password)
}

/// Shows the vault's files at `at` until it's unmounted, or, with `idle`,
/// until nothing used them for that long.
pub fn mount(
    data: &Path,
    at: &Path,
    password: &[u8],
    idle: Option<Duration>,
) -> Result<(), String> {
    let options: Vec<OsString> = idle
        .map(|idle| vec!["-idle".into(), format!("{}s", idle.as_secs()).into()])
        .unwrap_or_default();
    run(&options, &[data, at], password)
}

/// Takes the files away from `at`. Leaving them `at_once` does so even while
/// apps have some open: those stay open until the apps close them, and
/// nothing new opens.
pub fn unmount(at: &Path, at_once: bool) -> Result<(), String> {
    let mut command = Command::new(UNMOUNT);
    command.arg("-u");
    if at_once {
        command.arg("-z");
    }
    let status = command
        .arg(at)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| error.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(t!(L10N, "rover-vault-failed"))
    }
}
