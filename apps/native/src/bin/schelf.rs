use luft_native::{Sender, run};

#[path = "../../../system/schelf/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    let result = run("Schelf", adler::interface!("schelf"), backend::start);
    backend::finish();
    result
}
