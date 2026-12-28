use luft_native::{Sender, run};

#[path = "../../../system/settings/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    run("Settings", adler::interface!("settings"), backend::start)
}
