#[path = "../../../system/terminal/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("terminal")
        .plugin(crate::luft)
        .plugin(backend::backend)
        .run()
}
