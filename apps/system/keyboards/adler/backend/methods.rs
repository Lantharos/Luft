use adler::{App, State, command};
use keyboards_lib::method::{self, SavedMethod};
use keyboards_lib::{Made, files};

use super::library::Shelf;

#[command]
pub async fn open_method(shelf: State<Shelf>, id: String) -> Result<SavedMethod, String> {
    shelf.read(move || method::open(&id)).await
}

/// Makes an input method that types nothing yet.
#[command]
pub async fn create_method(app: App, shelf: State<Shelf>, name: String) -> Result<Made, String> {
    shelf
        .change(&app, move || method::create_named(&name))
        .await
}

#[command]
pub async fn save_method(app: App, shelf: State<Shelf>, method: SavedMethod) -> Result<(), String> {
    shelf.change(&app, move || method::save(&method)).await
}

/// Asks for a file with an input method and adds that. Gives null when the person changes their mind.
#[command]
pub async fn import_method(app: App, shelf: State<Shelf>) -> Result<Option<Made>, String> {
    let Some(path) = files::choose_method().await? else {
        return Ok(None);
    };
    let made = shelf
        .change(&app, move || method::import_path(&path))
        .await?;
    Ok(Some(made))
}

/// Saves an input method where the person says. Gives false when they change their mind.
#[command]
pub async fn export_method(shelf: State<Shelf>, id: String) -> Result<bool, String> {
    let file = shelf.read(move || method::export(&id)).await?;
    file.save_method().await
}
