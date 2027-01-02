#[path = "../../../system/terrarium/adler/backend/mod.rs"]
mod backend;

use backend::Alone;

pub fn main() -> adler::Result {
    let app = adler::app!("terrarium").plugin(crate::luft);
    match backend::alone() {
        None => app.plugin(|app| backend::backend(app, None)),
        Some(Alone { id, name }) => app
            .title(name)
            .many_instances()
            .never_restored()
            .plugin(|app| backend::backend(app, Some(id))),
    }
    .run()
}
