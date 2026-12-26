mod config;
mod first_boot;
mod install;
mod meet;
mod options;
mod phase;
mod service;
mod survey;
mod system;
mod unclaimed;

use std::process::ExitCode;

use clap::Parser;
use luft_i18n::{Localizer, localizer};
use options::Command;

pub static L10N: Localizer = localizer!("locales", ["installer"]);

fn main() -> ExitCode {
    let options = options::Options::parse();
    let result = match options.command {
        Some(Command::ExpireSetup) => first_boot::expire(&options.state_dir),
        Some(Command::PrepareSetup) => unclaimed::prepare_setup(),
        None => service::run(options),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error:#}");
            ExitCode::FAILURE
        }
    }
}
