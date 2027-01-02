#[path = "../../../system/setup/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("setup")
        .plugin(kontur::plugin)
        .plugin(backend::backend)
        .never_restored()
        .run()
}
