#[path = "../../../system/schelf/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    if let Some(done) = backend::decoding() {
        return done;
    }
    schelf_core::store::identify(schelf_core::store::Client::App);
    schelf_lib::dispatch();
    backend::run()
}
