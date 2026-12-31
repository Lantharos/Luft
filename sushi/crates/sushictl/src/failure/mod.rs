mod boot;
mod refused;
mod situation;

use std::path::Path;
use std::process::ExitCode;
use std::time::Duration;

use situation::{Action, Situation};
use sushi::{ask, system};

const RETRY_WAIT: Duration = Duration::from_secs(2);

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
        let chosen = ask::choose(&Situation::read(in_initrd).menu());
        let Some(action) = chosen.as_deref().and_then(Action::from_id) else {
            std::thread::sleep(RETRY_WAIT);
            continue;
        };
        let ready = match action {
            Action::Restart => Ok(()),
            Action::Previous => boot::go_back(),
            Action::Rescue => boot::rescue_next(),
        };
        match ready {
            Ok(()) => system::restart(),
            Err(error) => eprintln!("Couldn't choose what to start next: {error}"),
        }
    }
}
