use std::io::ErrorKind;
use std::path::Path;

use anyhow::Result;
use toml_edit::{DocumentMut, value};

use super::command::Tool;
use super::files::write;

pub const INITIAL_SESSION: &str = "lib/luft-greeter/initial-session.toml";
const SESSION: &str = "/usr/bin/luft-session";
const SETUP_SESSION: &str = "/usr/bin/luft-session --setup-only";
const ALREADY_STARTED: &str = "/run/greetd.run";

pub fn sign_in_at_start(initial_session: &Path, user: &str) -> Result<()> {
    let mut document = DocumentMut::new();
    document["user"] = value(user);
    document["command"] = value(SESSION);
    write(initial_session, &document.to_string())
}

pub fn start_setup_at_start(initial_session: &Path, user: &str) -> Result<()> {
    let mut document = DocumentMut::new();
    document["user"] = value(user);
    document["command"] = value(SETUP_SESSION);
    write(initial_session, &document.to_string())
}

/// Whom `initial_session` starts a session for.
pub fn signs_in(initial_session: &Path) -> Option<String> {
    let document: DocumentMut = std::fs::read_to_string(initial_session)
        .ok()?
        .parse()
        .ok()?;
    Some(document.get("user")?.as_str()?.to_owned())
}

pub fn stop_signing_in(initial_session: &Path) -> Result<()> {
    match std::fs::remove_file(initial_session) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

pub fn start_again() -> Result<()> {
    stop_signing_in(Path::new(ALREADY_STARTED))?;
    Tool::new("systemctl")
        .args(["restart", "--no-block", "greetd.service"])
        .run()
}
