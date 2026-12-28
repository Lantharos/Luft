use luft_native::{Sender, run};

#[path = "../../../system/rover/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    run("Rover", adler::interface!("rover"), backend::start)
}
