use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;

use luft_i18n::t;
use luft_policy::Policy;
use luft_software::apps::program;

use crate::l10n::L10N;

/// Runs the program, then leaves the shell open so what it wrote stays readable.
const KEEP_OPEN: &str = r#""$1"; exec "${SHELL:-/bin/sh}""#;

/// Lets the program run, then starts it: on its own when it opens windows, otherwise in
/// Terminal.
pub fn run(path: &str, token: Option<&str>) -> Result<(), String> {
    if !Policy::load().apps.downloaded {
        return Err(t!(L10N, "desktop-program-blocked"));
    }
    let path = Path::new(path)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    let facts = program::inspect(&path).ok_or_else(|| t!(L10N, "desktop-program-unreadable"))?;
    let folder = path
        .parent()
        .ok_or_else(|| t!(L10N, "desktop-program-unreadable"))?;
    program::allow(&path).map_err(|error| error.to_string())?;
    let mut command = if facts.graphical {
        let mut command = Command::new(&path);
        command.current_dir(folder);
        command
    } else {
        let mut command = luft_app::launch::terminal(folder)
            .ok_or_else(|| t!(L10N, "desktop-program-no-terminal"))?;
        command.args(["--", "sh", "-c", KEEP_OPEN, "sh"]).arg(&path);
        command
    };
    luft_app::launch::pass_token(&mut command, token);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0)
        .spawn()
        .map(|mut child| {
            thread::spawn(move || child.wait());
        })
        .map_err(|error| error.to_string())
}
