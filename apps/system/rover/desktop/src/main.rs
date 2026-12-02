struct Command {
    flag: &'static str,
    run: fn() -> Result<(), String>,
    success: Option<&'static str>,
    failure: &'static str,
}

const PORTAL_BACKEND: &str = "--portal-backend";

const COMMANDS: [Command; 5] = [
    Command {
        flag: "--install-file-chooser-portal",
        run: rover_lib::install_file_chooser_portal,
        success: Some("Rover file chooser portal installed for this user."),
        failure: "Could not install the Rover file chooser portal",
    },
    Command {
        flag: "--file-manager-bus",
        run: rover_lib::run_file_manager_bus,
        success: None,
        failure: "Rover file manager bus failed",
    },
    Command {
        flag: "--install-file-manager-bus",
        run: rover_lib::install_file_manager_bus,
        success: Some("Rover file manager bus installed for this user."),
        failure: "Could not install the Rover file manager bus",
    },
    Command {
        flag: rover_lib::HOLD_FILE,
        run: rover_lib::hold_file,
        success: None,
        failure: "Rover couldn't hold the opened file",
    },
    Command {
        flag: rover_lib::HOLD_VAULT,
        run: rover_lib::hold_vault,
        success: None,
        failure: "Rover couldn't hold the unlocked vault",
    },
];

fn main() {
    let args: Vec<std::ffi::OsString> = std::env::args_os().collect();
    if sabine::dispatch_host_mode_from_args(&args) {
        return;
    }
    if args.iter().any(|arg| arg == PORTAL_BACKEND) {
        rover_lib::run_portal_backend();
    }
    let Some(command) = COMMANDS
        .iter()
        .find(|command| args.iter().any(|arg| arg == command.flag))
    else {
        if rover_lib::browsing_refused() {
            return;
        }
        rover_lib::run_app();
    };
    match (command.run)() {
        Ok(()) => {
            if let Some(success) = command.success {
                println!("{success}");
            }
        }
        Err(error) => {
            eprintln!("{}: {error}", command.failure);
            std::process::exit(1);
        }
    }
}
