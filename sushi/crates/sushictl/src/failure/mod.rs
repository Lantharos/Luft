mod boot;
mod disk;
mod keys;
mod refused;
mod shell;
mod situation;
mod splash;
mod text;
mod tpm;

use std::path::Path;
use std::process::{Command, ExitCode};
use std::time::Duration;

use situation::{Action, Situation};

const RETRY_WAIT: Duration = Duration::from_secs(2);

fn systemctl(arguments: &[&str]) -> bool {
    Command::new("systemctl")
        .args(arguments)
        .status()
        .is_ok_and(|status| status.success())
}

fn restart() -> ! {
    if !systemctl(&["reboot"]) {
        systemctl(&["reboot", "--force", "--force"]);
    }
    loop {
        std::thread::park();
    }
}

pub fn check_files() -> ExitCode {
    let refused = refused::system_files();
    refused.iter().for_each(|message| eprintln!("{message}"));
    if refused.is_empty() {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

pub fn run() -> ! {
    let in_initrd = Path::new("/etc/initrd-release").exists();
    loop {
        let screen = Situation::read(in_initrd).screen();
        let (chosen, on_splash) = match splash::ask(&screen) {
            Some(chosen) => (Some(chosen), true),
            None => (text::ask(&screen), false),
        };
        let Some(action) = chosen.as_deref().and_then(Action::from_id) else {
            std::thread::sleep(RETRY_WAIT);
            continue;
        };
        match action {
            Action::Restart => restart(),
            Action::Previous => match boot::go_back() {
                Ok(()) => restart(),
                Err(error) => eprintln!("Couldn't choose the previous version: {error}"),
            },
            Action::Shell => shell::open(on_splash, in_initrd),
        }
    }
}
