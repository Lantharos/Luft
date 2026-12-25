mod service;
mod update;

use std::process::ExitCode;

use luft_organization::Error;

use service::{NAME, Organization, PATH};

fn finish(result: Result<(), Error>) -> ExitCode {
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn main() -> ExitCode {
    luft_dbus::panics::report();
    match std::env::args().nth(1).as_deref() {
        Some("image") => finish(update::image()),
        Some("update") => finish(update::fetch()),
        _ => {
            let runtime = tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
                .expect("a runtime");
            match runtime.block_on(luft_dbus::idle::serve(NAME, PATH, Organization::new)) {
                Ok(()) => ExitCode::SUCCESS,
                Err(error) => {
                    eprintln!("{error}");
                    ExitCode::FAILURE
                }
            }
        }
    }
}
