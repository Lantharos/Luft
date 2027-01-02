use adler::{App, State, command};
use keyboards_lib::characters::{self, Character};
use keyboards_lib::layout::{
    self, Layout, LayoutEntry, LayoutFormat, Sign, StandardDeadKey, Viewed,
};
use keyboards_lib::{Made, files};

use super::library::Shelf;

/// The layouts that come with the system, by name.
#[command]
pub async fn system_layouts(shelf: State<Shelf>) -> &'static [LayoutEntry] {
    shelf.read(layout::system).await
}

/// The dead keys that come with the system, the usual ones first.
#[command]
pub async fn standard_dead_keys(shelf: State<Shelf>) -> Vec<StandardDeadKey> {
    shelf.read(layout::dead_keys).await
}

/// Reads a layout that was made here, to change it.
#[command]
pub async fn open_layout(shelf: State<Shelf>, id: String) -> Result<Layout, String> {
    shelf.read(move || layout::open(&id)).await
}

/// Reads any layout, to look at it.
#[command]
pub async fn view_layout(shelf: State<Shelf>, id: String) -> Result<Viewed, String> {
    shelf.read(move || layout::view(&id)).await
}

/// Makes a layout out of another one, which stays as it is.
#[command]
pub async fn create_layout(
    app: App,
    shelf: State<Shelf>,
    name: String,
    from: String,
) -> Result<Made, String> {
    shelf
        .change(&app, move || layout::create_from(&name, &from))
        .await
}

#[command]
pub async fn save_layout(app: App, shelf: State<Shelf>, layout: Layout) -> Result<(), String> {
    shelf.change(&app, move || layout::save(&layout)).await
}

/// Asks for a file with a layout and adds that. Gives null when the person changes their mind.
#[command]
pub async fn import_layout(app: App, shelf: State<Shelf>) -> Result<Option<Made>, String> {
    let Some(path) = files::choose_layout().await? else {
        return Ok(None);
    };
    let made = shelf
        .change(&app, move || layout::import_path(&path))
        .await?;
    Ok(Some(made))
}

/// Saves a layout where the person says. Gives false when they change their mind.
#[command]
pub async fn export_layout(
    shelf: State<Shelf>,
    id: String,
    format: LayoutFormat,
) -> Result<bool, String> {
    let file = shelf.read(move || layout::export(&id, format)).await?;
    file.save_layout().await
}

/// A name for another dead key of a layout, which neither other layouts nor `taken` have.
#[command]
pub async fn free_keysym(
    shelf: State<Shelf>,
    id: String,
    taken: Vec<String>,
) -> Result<String, String> {
    shelf.read(move || layout::free_keysym(&id, &taken)).await
}

/// What a key has to send to type a character.
#[command]
pub fn sign_for(text: String) -> Result<Sign, String> {
    layout::sign_for(&text)
}

/// What a key sends by its name, such as `F13`. Gives null when nothing is called that.
#[command]
pub fn sign_named(keysym: String) -> Option<Sign> {
    Sign::from_name(&keysym)
}

/// Every character by its name, and the emoji.
#[command]
pub async fn all_characters(shelf: State<Shelf>) -> &'static [Character] {
    shelf.read(characters::all).await
}
