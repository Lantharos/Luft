use luft_native::Sender;

#[path = "../../../system/schelf/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    if let Some(done) = backend::decoding() {
        return done;
    }
    schelf_core::store::identify(schelf_core::store::Client::App);
    schelf_lib::native::dispatch();
    backend::run()
}
