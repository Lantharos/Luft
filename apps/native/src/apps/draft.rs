#[path = "../../../system/draft/app/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("draft")
        .plugin(crate::luft)
        .plugin(backend::backend)
        .run()
}
