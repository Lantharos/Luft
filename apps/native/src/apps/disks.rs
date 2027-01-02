#[path = "../../../system/disks/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    adler::app!("disks")
        .plugin(crate::luft)
        .plugin(backend::backend)
        .run()
}
