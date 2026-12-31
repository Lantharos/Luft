use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result, bail};
use rustix::process::{getgroups, getuid};

const PROGRAM: &str = "/usr/libexec/sushi-rescue";
const SHELL: &str = "/bin/bash";
const CLEAR: &str = "\x1b[H\x1b[2J";

/// What greetd runs as whoever signed in.
pub fn command() -> [String; 2] {
    [PROGRAM.to_owned(), "terminal".to_owned()]
}

fn is_administrator() -> bool {
    let group = unsafe { libc::getgrnam(c"wheel".as_ptr()).as_ref() };
    group.is_some_and(|group| {
        getgroups().is_ok_and(|groups| groups.iter().any(|own| own.as_raw() == group.gr_gid))
    })
}

pub fn open() -> Result<()> {
    if getuid().is_root() {
        bail!("Rescue's terminal is for whoever signed in");
    }
    let user = std::env::var("USER").context("Nobody is signed in")?;
    let sudo = if is_administrator() {
        " Use sudo to change the system."
    } else {
        ""
    };
    println!("{CLEAR}You're signed in as {user}.{sudo}\nType exit to restart the computer.\n");
    let shell = std::env::var("SHELL").unwrap_or_else(|_| SHELL.to_owned());
    let name = Path::new(&shell)
        .file_name()
        .unwrap_or_default()
        .to_string_lossy();
    let error = Command::new(&shell).arg0(format!("-{name}")).exec();
    Err(error).with_context(|| format!("Couldn't start {shell}"))
}
