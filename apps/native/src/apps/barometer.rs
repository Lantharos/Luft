#[path = "../../../system/barometer/app/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("barometer")
        .plugin(crate::luft)
        .plugin(backend::backend)
        .run()
}
