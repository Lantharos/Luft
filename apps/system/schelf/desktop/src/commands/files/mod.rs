pub mod program;

use luft_app::Commands;
use sabine::SabineWindow;
use schelf_core::files::inspect;
use serde::Deserialize;
use specta::Type;

#[derive(Deserialize, Type)]
struct File {
    path: String,
}

#[derive(Deserialize, Type)]
struct Run {
    path: String,
    token: Option<String>,
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command("files_inspect", |File { path }| inspect(&path))
        .command("files_run", |Run { path, token }| {
            program::run(&path, token.as_deref())
        })
}
