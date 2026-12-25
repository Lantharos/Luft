mod bus;
mod changes;
mod cli;
mod developer;
mod extension;
mod failure;
mod logs;
mod machines;
mod mcp;
mod org;
mod output;
mod policy;
mod report;
mod settings;
mod skills;
mod status;
mod update;

use std::process::ExitCode;

use clap::{CommandFactory, Parser};

use cli::{Cli, Command};
use failure::Outcome;
use output::Output;

fn run(cli: Cli) -> Outcome {
    let output = Output { json: cli.json };
    match cli.command {
        Command::Skills { action } => skills::run(action, output),
        Command::Status => status::run(output),
        Command::Update { action } => update::run(action, output),
        Command::Channel { channel } => update::channel(channel, output),
        Command::Developer { action } => developer::run(action, output),
        Command::Settings { action } => settings::run(action, output),
        Command::Set(set) => changes::set(&set.changes, false, output),
        Command::Apply { file } => changes::apply_file(&file, output),
        Command::Undo => changes::undo(output),
        Command::History { limit } => changes::history(limit, output),
        Command::Policy { action } => policy::run(action, output),
        Command::Org { action } => org::run(action, output),
        Command::Logs(arguments) => logs::run(arguments, output),
        Command::Report { output: path } => report::run(path, output),
        Command::Extension { action } => extension::run(action, output),
        Command::Machines { action } => machines::run(action, output),
        Command::Mcp => mcp::serve(),
        Command::Completions { shell } => {
            clap_complete::generate(shell, &mut Cli::command(), "luft", &mut std::io::stdout());
            Ok(())
        }
    }
}

fn main() -> ExitCode {
    luft_dbus::panics::report();
    unsafe { libc::signal(libc::SIGPIPE, libc::SIG_DFL) };
    let cli = Cli::parse();
    let json = cli.json;
    match run(cli) {
        Ok(()) => ExitCode::SUCCESS,
        Err(failure) => {
            if json {
                eprintln!(
                    "{}",
                    serde_json::json!({ "error": failure.message, "exit": failure.exit as u8 })
                );
            } else {
                eprintln!("{failure}");
            }
            failure.code()
        }
    }
}
