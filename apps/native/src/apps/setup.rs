use crate::luft;

#[path = "../../../system/setup/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("setup")
        .plugin(luft)
        .plugin(backend::backend)
        .never_restored()
        .run()
}
