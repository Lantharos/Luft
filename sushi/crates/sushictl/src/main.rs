mod console;
mod failure;

use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Duration;

use clap::{Parser, Subcommand};

use sushi::display::drivers;
use sushi::ipc::control::{self, Command, KeyEnrollment, Mode};

const NOTICE_WAIT: Duration = Duration::from_secs(300);
const DRIVER_WAIT: Duration = Duration::from_secs(20);
const DISPLAY_WAIT: Duration = Duration::from_secs(5);

#[derive(Parser)]
#[command(name = "sushictl", version, about = "Control the Sushi boot splash")]
struct Cli {
    #[command(subcommand)]
    command: Action,
}

#[derive(Subcommand)]
enum Action {
    /// Start fading the splash out to hand the display to the next program, keeping the last frame on screen
    Deactivate,
    /// Wait until the splash let go of the display
    Wait,
    /// Close the splash and return to the text console
    Quit,
    /// Move the splash into another root file system, such as the installed system when the initramfs hands over to it
    UpdateRoot { root: PathBuf },
    /// Take the screen back and show the splash: boot-up, shutdown, reboot, system-upgrade or erasing
    Show { mode: Mode },
    /// Print whether the splash is showing, handing over, or holding the display between sessions
    Status,
    /// Load the graphics drivers the splash takes over itself: through the splash when it's showing, directly otherwise
    LoadDrivers,
    /// Explain the key enrollment screen at the next restart, or show a notice from a file now and wait until it's dismissed
    Notice {
        #[command(subcommand)]
        notice: Notice,
    },
    /// Explain why the computer couldn't start and offer what can be done, in place of an emergency or rescue shell
    Failure,
    /// Fail when the kernel refused a system file because it doesn't match the version that started
    CheckFiles,
    /// Take the screen back and say Luft is moving to the drive named
    Moving { drive: Vec<String> },
    /// Show how far the activity on screen is, in percent
    Progress { percent: u8 },
    /// Answer password requests on the text console while the splash isn't showing, reading recovery keys however they're spaced
    AskOnConsole,
}

#[derive(Subcommand)]
enum Notice {
    KeyEnrollment {
        code: String,
        /// Say that the key wasn't added at the last restart
        #[arg(long)]
        again: bool,
    },
    Clear,
    /// Show the notice described in a file and print the key that dismissed it, if it offered one
    Show {
        file: PathBuf,
    },
}

fn load_drivers() -> ExitCode {
    if drivers::waiting().is_empty() {
        return ExitCode::SUCCESS;
    }
    if let Err(error) = control::send(&Command::LoadDrivers, DRIVER_WAIT) {
        eprintln!("Loading the graphics drivers without the splash: {error}");
    }
    let left = drivers::waiting().all();
    if left.is_empty() {
        return ExitCode::SUCCESS;
    }
    match drivers::load(&left) {
        Ok(status) if status.success() => ExitCode::SUCCESS,
        Ok(status) => {
            eprintln!("Loading {} failed: {status}", left.join(", "));
            ExitCode::FAILURE
        }
        Err(error) => {
            eprintln!("Couldn't run modprobe: {error}");
            ExitCode::FAILURE
        }
    }
}

fn wait_for_display() -> ExitCode {
    match control::wait_for_display(DISPLAY_WAIT) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("The splash still has the display: {error}");
            ExitCode::FAILURE
        }
    }
}

fn main() -> ExitCode {
    let command = match Cli::parse().command {
        Action::LoadDrivers => return load_drivers(),
        Action::Failure => return failure::run(),
        Action::CheckFiles => return failure::check_files(),
        Action::AskOnConsole => return console::run(),
        Action::Wait => return wait_for_display(),
        Action::Deactivate => Command::Deactivate,
        Action::Quit => Command::Quit,
        Action::UpdateRoot { root } => Command::UpdateRoot(root),
        Action::Show { mode } => Command::Show(mode),
        Action::Status => Command::Status,
        Action::Moving { drive } => Command::Moving(drive.join(" ")),
        Action::Progress { percent } => Command::Progress(Some(percent.min(100))),
        Action::Notice {
            notice: Notice::KeyEnrollment { code, again },
        } => Command::KeyEnrollmentNotice(Some(KeyEnrollment { code, again })),
        Action::Notice {
            notice: Notice::Clear,
        } => Command::KeyEnrollmentNotice(None),
        Action::Notice {
            notice: Notice::Show { file },
        } => Command::ShowNotice(file),
    };
    let wait = match command {
        Command::Show(Mode::Shutdown) | Command::ShowNotice(_) => NOTICE_WAIT,
        Command::UpdateRoot(_) => DRIVER_WAIT,
        _ => Duration::from_secs(5),
    };
    match control::send(&command, wait) {
        Ok(reply) if reply == "ok" => ExitCode::SUCCESS,
        Ok(reply) if reply.starts_with("key ") => {
            println!("{}", &reply["key ".len()..]);
            ExitCode::SUCCESS
        }
        Ok(reply) if command == Command::Status => {
            println!("{reply}");
            ExitCode::SUCCESS
        }
        Ok(reply) => {
            eprintln!("{reply}");
            ExitCode::FAILURE
        }
        Err(error) => {
            eprintln!("Sushi isn't running: {error}");
            ExitCode::FAILURE
        }
    }
}
