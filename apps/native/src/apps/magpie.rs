#[path = "../../../system/magpie/app/backend/mod.rs"]
mod backend;

use adler::Launch;

pub fn main() -> adler::Result {
    let app = adler::app!("magpie")
        .plugin(crate::luft)
        .plugin(backend::backend);
    match backend::shape(&Launch::of_process()) {
        Some((width, height)) => app.size(width, height),
        None => app,
    }
    .run()
}
