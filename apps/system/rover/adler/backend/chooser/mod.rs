mod folder;
mod picker;

use std::path::{Path, PathBuf};

use adler::{App, Builder, State, Topic, command, commands, events, topics};
use gio::File;
use gio::glib;
use gio::prelude::*;
use luft_i18n::t;
use rover_lib::{ChooserConfig, chooser_confinement, vaults};

use super::files::inspect::{Metadata, read};
use super::folder::{self as folders, Folders};
use super::locations::settings::{self, Settings};
use super::locations::{self, Place, PlaceIcon, sidebar};
use super::{cloud, drives, preview};
use crate::apps::rover::L10N;
use folder::{BESIDE, PICKED_FROM};
use picker::Picker;

/// What is to be picked.
pub static WANTED: Topic<ChooserConfig> = Topic::new("wanted").from_setup();

fn allowed(path: &Path) -> bool {
    chooser_confinement().allows(path) && !vaults::inside_locked(path)
}

fn invalid() -> String {
    t!(L10N, "rover-files-invalid-source")
}

fn writable(path: &Path) -> bool {
    rustix::fs::access(path, rustix::fs::Access::WRITE_OK).is_ok()
}

fn local(uri: &str) -> Result<PathBuf, String> {
    File::for_uri(uri).path().ok_or_else(invalid)
}

/// The dialog other apps pick files with.
pub fn chooser(config: ChooserConfig) -> impl FnOnce(Builder) -> Builder {
    |app| {
        app.plugin(preview::preview)
            .commands(commands![
                visit,
                go_to,
                create_folder,
                pick,
                pick_pinned,
                replace,
                inspect,
                folders::follow_beside,
                folders::refresh,
                locations::folders_in,
                settings::keep_layout,
                settings::keep_folder_view,
                drives::windows::open_windows,
            ])
            .topics(topics![
                WANTED,
                PICKED_FROM,
                locations::PLACES,
                settings::LAYOUT,
                settings::FOLDER_VIEWS,
                sidebar::SIDEBAR,
                drives::devices::DEVICES,
                drives::devices::SYSTEM_SPACE,
                drives::windows::WINDOWS,
                cloud::QUOTAS,
            ])
            .events(events![folders::LISTED, folders::CHANGED, folders::TOUCHED])
            .setup(|app| start(&app, config))
    }
}

fn start(app: &App, mut config: ChooserConfig) -> adler::Result {
    let root = chooser_confinement().root();
    config.root = root.map(|path| path.to_string_lossy().into_owned());
    let home = root.map_or_else(glib::home_dir, Path::to_path_buf);
    let first = config
        .current_folder
        .as_ref()
        .map(PathBuf::from)
        .filter(|path| path.is_absolute() && allowed(path) && path.read_dir().is_ok())
        .unwrap_or_else(|| home.clone());
    let confined = root.is_some();
    let places = if confined {
        vec![Place::new(
            &File::for_path(&home),
            PlaceIcon::FolderDocuments,
        )]
    } else {
        let mut places = locations::places();
        places.retain(|place| place.uri.starts_with("file:"));
        places
    };
    app.send(&locations::PLACES, places.as_slice());
    app.send(&WANTED, &config);

    let settings = if confined {
        Settings::blank()
    } else {
        Settings::open()
    };
    let kept = settings.read();
    settings::announce(app, &kept);
    sidebar::announce(app, &kept);
    if !confined {
        drives::watch(app, drives::Window::Picker);
        adler::spawn(cloud::watch_quotas(app.clone()));
    }
    app.manage(settings);
    app.manage(Folders::new(File::for_path(&first), BESIDE));
    let picker = app.manage(Picker::new(app.clone(), config));
    if picker.visit(&first).is_err() {
        picker.visit(&home)?;
    }
    Ok(())
}

/// Opens a folder to pick from.
#[command]
pub fn visit(picker: State<Picker>, uri: String) -> Result<(), String> {
    picker.begin()?;
    if uri == "recent:///" {
        return picker.visit_recent();
    }
    picker.visit(&local(&uri)?)
}

/// Opens the folder a typed address leads to.
#[command]
pub fn go_to(picker: State<Picker>, address: String) -> Result<(), String> {
    picker.begin()?;
    let base = File::for_path(&*picker.folder());
    let destination = locations::at(&base.uri(), address.trim());
    picker.visit(&destination.path().ok_or_else(invalid)?)
}

/// Makes a folder in the open one and opens it.
#[command]
pub fn create_folder(picker: State<Picker>, name: String) -> Result<(), String> {
    picker.begin()?;
    picker.create(&name)
}

/// Picks files, or the name to save one under as it was typed and as it is once it's complete. Gives
/// the names of files that would be written over, which [`replace`] allows.
#[command]
pub fn pick(
    picker: State<Picker>,
    uris: Vec<String>,
    typed: String,
    completed: String,
    filter: Option<u32>,
) -> Result<Vec<String>, String> {
    picker.begin()?;
    picker.pick(&uris, &typed, &completed, filter)
}

/// Picks a file from the sidebar, and gives the same as [`pick`].
#[command]
pub fn pick_pinned(
    picker: State<Picker>,
    settings: State<Settings>,
    uri: String,
    filter: Option<u32>,
) -> Result<Vec<String>, String> {
    picker.begin()?;
    picker.pick_pinned(&settings, local(&uri)?, filter)
}

/// Goes ahead with what was picked although it writes over files.
#[command]
pub fn replace(picker: State<Picker>) -> Result<(), String> {
    picker.replace()
}

/// Looks closely at a file in the open folder. A preview has what is written in it, with its
/// formatting if wanted.
#[command]
pub async fn inspect(
    picker: State<Picker>,
    uri: String,
    preview: bool,
    formatted: bool,
) -> Result<Metadata, String> {
    let path = local(&uri)?;
    if !picker.listed(&path) || !allowed(&path) || vaults::is_locked(&path, path.is_dir()) {
        return Err(invalid());
    }
    adler::blocking(move || read(&File::for_uri(&uri), preview, formatted)).await
}
