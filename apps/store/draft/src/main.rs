mod code;
mod documents;
mod folder;
mod recent;
mod settings;
mod words;

use std::path::PathBuf;

use adler::edit::Document;
use adler::{Event, command};

use code::languages::{self, Choice};
use code::reading::{self, Block};
use documents::Documents;
use folder::index::Index;

/// Files and folders that Draft was opened with while it was open already.
static LAUNCHED: Event<Vec<PathBuf>> = Event::new("launched");

/// A Markdown document the way it reads, with the pictures it has from `folder` on.
#[command]
async fn read_markdown(document: Document, folder: Option<PathBuf>) -> Vec<Block> {
    adler::blocking(move || reading::blocks(&document.text(), folder.as_deref())).await
}

#[command]
fn language_choices() -> Vec<Choice> {
    languages::choices()
}

/// Shows a file where it is, in the app for files.
#[command]
async fn show_in_folder(path: PathBuf) -> Result<(), String> {
    luft_app::file_manager::show_in_folder(&path, None).await
}

fn main() -> adler::Result {
    adler::app!()
        .plugin(kontur::plugin)
        .commands(adler::commands![
            read_markdown,
            language_choices,
            show_in_folder,
            settings::change_settings,
            recent::forget,
            recent::papers,
            folder::list,
            folder::index::index_files,
            folder::index::find_files,
            documents::new_document,
            documents::close_documents,
            documents::set_language,
            documents::set_indent,
            documents::find_indent,
            documents::set_returns,
            documents::set_encoding,
            documents::opening::open_paths,
            documents::opening::choose_files,
            documents::opening::reload,
            documents::saving::save_document,
            documents::disk::keep_mine,
            documents::backups::finish,
            documents::session::begin,
            documents::session::remember,
        ])
        .topics(adler::topics![
            documents::FILES,
            documents::session::SESSIONS,
            recent::RECENT,
            settings::SETTINGS,
        ])
        .events(adler::events![LAUNCHED, documents::disk::FOLDERS_CHANGED])
        .setup(|app| {
            app.manage(Documents::new(&app)?);
            app.manage(Index::default());
            app.send(&documents::FILES, &Vec::new());
            Ok(())
        })
        .on_launch(|app, launch| {
            if !launch.files.is_empty() {
                app.emit(&LAUNCHED, launch.files.clone());
            }
        })
        .run()
}
