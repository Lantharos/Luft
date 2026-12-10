mod archive;
mod download;
mod install;
mod installed;
mod store;
mod themes;
mod vetting;
mod xcursor;

use luft_app::launch;
use luft_app::{Commands, Empty, Events};
use sabine::{BridgeEvent, SabineWindow};
use serde::{Deserialize, Serialize};

use install::InstallState;
use specta::Type;

const INSTALL_PROGRESS: BridgeEvent<InstallEvent> = BridgeEvent::new("appearance.cursorInstall");

#[derive(Deserialize, Type)]
struct Product {
    id: u64,
    token: Option<String>,
}

#[derive(Deserialize, Type)]
struct Install {
    id: u64,
    file: u32,
}

#[derive(Serialize, Type)]
struct InstallEvent {
    id: u64,
    #[serde(flatten)]
    progress: InstallState,
}

fn install(events: &Events, Install { id, file }: Install) -> Result<(), String> {
    let events = events.clone();
    std::thread::spawn(move || {
        let report = |progress| {
            events.emit(INSTALL_PROGRESS, InstallEvent { id, progress });
        };
        report(match install::install(id, file, &report) {
            Ok(themes) => InstallState::Installed { themes },
            Err(error) => InstallState::Failed { error },
        });
    });
    Ok(())
}

fn launch(uri: &str, token: Option<&str>) -> Result<(), String> {
    launch::open(uri, token).map_err(|error| error.to_string())
}

fn open_page(Product { id, token }: Product) -> Result<(), String> {
    launch(&store::product_page(id), token.as_deref())
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&INSTALL_PROGRESS)
        .command("appearance_cursor_themes", |Empty {}| Ok(themes::list()))
        .command("appearance_cursor_store", store::browse)
        .with("appearance_cursor_install", events, install)
        .command("appearance_cursor_open_page", open_page)
}
