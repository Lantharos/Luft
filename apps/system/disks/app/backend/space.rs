use std::path::PathBuf;

use adler::{App, State, Topic, command};
use disks_lib::space::{Cleanup, Explorer, SpaceUpdate};

/// What was measured last of a folder.
pub static SPACE: Topic<SpaceUpdate> = Topic::new("space");
/// Where the drive Luft runs from is mounted whole.
pub static SYSROOT: Topic<String> = Topic::new("sysroot").from_setup();

pub fn manage(app: &App) {
    app.manage(Explorer::default());
}

/// Begins to measure a folder.
#[command]
pub fn measure_folder(
    app: App,
    explorer: State<Explorer>,
    folder: PathBuf,
) -> Result<SpaceUpdate, String> {
    explorer.start(&folder, move |now| app.send(&SPACE, &now))
}

/// Begins to measure Luft’s own drive by its parts.
#[command]
pub fn measure_luft(app: App, explorer: State<Explorer>) -> Result<SpaceUpdate, String> {
    explorer.start_luft(move |now| app.send(&SPACE, &now))
}

/// Looks at a folder in the one that’s measured, by the names on the way to it.
#[command]
pub fn view_folder(explorer: State<Explorer>, path: Vec<String>) -> Result<SpaceUpdate, String> {
    explorer.view(path)
}

#[command]
pub async fn move_to_trash(
    explorer: State<Explorer>,
    path: Vec<String>,
) -> Result<SpaceUpdate, String> {
    let explorer = (*explorer).clone();
    adler::blocking(move || explorer.trash(path)).await
}

#[command]
pub async fn clean_up(explorer: State<Explorer>, what: Cleanup) -> Result<(), String> {
    let explorer = (*explorer).clone();
    adler::blocking(move || explorer.clean(what)).await
}

/// Shows something that was measured in the file manager.
#[command]
pub async fn show_in_files(
    app: App,
    explorer: State<Explorer>,
    path: Vec<String>,
) -> Result<(), String> {
    let token = app.activation_token().await;
    explorer.show(path, token.as_deref()).await
}

#[command]
pub fn stop_measuring(explorer: State<Explorer>) {
    explorer.stop();
}
