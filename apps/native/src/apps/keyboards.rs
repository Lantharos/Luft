use gio::glib::MainContext;

#[path = "../../../system/keyboards/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("keyboards")
        .plugin(crate::luft)
        .plugin(backend::backend)
        .executor(|app| MainContext::new().block_on(app))
        .run()
}
