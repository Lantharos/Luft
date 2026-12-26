mod activation;
mod build;
mod changes;
mod extensions;
mod local;
mod repositories;
mod service;
mod state;
mod store;

use std::process::ExitCode;

fn main() -> ExitCode {
    luft_dbus::panics::report();
    let result = match std::env::args().nth(1).as_deref() {
        None => service::run(),
        Some("activate") => activation::serve(),
        Some("unlock") => activation::unlock(),
        Some("start") => activation::start(),
        Some("withdraw") => activation::withdraw(),
        Some(other) => Err(anyhow::anyhow!("Unknown command {other}")),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error:#}");
            ExitCode::FAILURE
        }
    }
}
