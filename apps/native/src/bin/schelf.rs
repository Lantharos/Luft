use luft_native::{Sender, run};

#[path = "../../../system/schelf/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    schelf_core::store::identify(schelf_core::store::Client::App);
    schelf_lib::native::dispatch();
    let result = run("Schelf", adler::interface!("schelf"), backend::start);
    backend::finish();
    result
}
