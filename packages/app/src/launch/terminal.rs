use std::ffi::OsString;
use std::path::Path;
use std::process::Command;

use gio::prelude::*;

const TERMINAL: &str = "com.lantharos.terminal.desktop";

/// Terminal, set to open in `folder`.
pub fn terminal(folder: &Path) -> Option<Command> {
    let commandline = gio_unix::DesktopAppInfo::new(TERMINAL)?.commandline()?;
    let program = gio::glib::shell_parse_argv(commandline)
        .ok()?
        .into_iter()
        .next()?;
    let mut working_directory = OsString::from("--working-directory=");
    working_directory.push(folder);
    let mut command = Command::new(program);
    command.arg(working_directory).current_dir(folder);
    Some(command)
}
