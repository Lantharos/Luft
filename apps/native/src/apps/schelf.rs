#[path = "../../../system/schelf/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::shell::Error> {
    if let Some(done) = backend::decoding() {
        return done;
    }
    schelf_core::store::identify(schelf_core::store::Client::App);
    schelf_lib::dispatch();
    backend::run()
}
