use luft_native::{Sender, run};

#[path = "../../../system/schelf/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    run("Schelf", adler::interface!("schelf"), backend::start)
}
