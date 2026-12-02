use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::Stdio;
use std::thread;

use luft_i18n::t;

use crate::l10n::L10N;

pub fn open(path: &str, token: Option<&str>) -> Result<(), String> {
    let path = Path::new(path);
    let folder = if path.is_dir() {
        path
    } else {
        path.parent()
            .ok_or_else(|| t!(L10N, "rover-terminal-no-folder"))?
    };
    let mut command =
        luft_app::launch::terminal(folder).ok_or_else(|| t!(L10N, "rover-terminal-missing"))?;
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
        .map_err(|error| t!(L10N, "rover-terminal-failed", error = error.to_string()))
}
