use std::path::{Path, PathBuf};
use std::sync::Arc;

use luft_app::{Activation, Appearance, Events, whole_window_regions};
use parking_lot::{Mutex, RwLock};
use serde::Serialize;
use specta::Type;

use crate::launch::LaunchRequest;
use crate::pty::{Sessions, TerminalSize};
use crate::settings::Settings;
use crate::shell;

#[derive(Clone)]
pub struct State {
    pub events: Events,
    pub sessions: Sessions,
    pub settings: Arc<RwLock<Settings>>,
    launch: Arc<Mutex<LaunchRequest>>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    settings: Settings,
    launch: LaunchRequest,
    sessions: Vec<u32>,
    default_shell: String,
    shells: Vec<String>,
    #[serde(flatten)]
    appearance: Appearance,
}

impl State {
    pub fn new() -> Self {
        let settings = Settings::load();
        Self {
            events: Events::default(),
            sessions: Sessions::default(),
            settings: Arc::new(RwLock::new(settings)),
            launch: Arc::new(Mutex::new(LaunchRequest::parse(
                &Activation::current_process(),
            ))),
        }
    }

    pub async fn app_state(&self) -> AppState {
        let appearance = Appearance::current().await;
        AppState {
            settings: self.settings.read().clone(),
            launch: std::mem::take(&mut *self.launch.lock()),
            sessions: self.sessions.ids(),
            default_shell: shell::default_shell().to_string_lossy().into_owned(),
            shells: shell::available_shells(),
            appearance,
        }
    }

    pub fn update_settings(&self, next: Settings) -> Result<(), String> {
        let translucent = next.translucent;
        let previous = std::mem::replace(&mut *self.settings.write(), next);
        if previous.translucent != translucent {
            self.events.set_regions(&whole_window_regions(translucent));
        }
        self.settings.read().save()
    }

    pub fn spawn(&self, request: LaunchRequest, size: TerminalSize) -> Result<u32, String> {
        let shell = self
            .settings
            .read()
            .shell
            .clone()
            .map(PathBuf::from)
            .filter(|shell| shell.is_file())
            .unwrap_or_else(shell::default_shell);
        let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
        let directory = request
            .directory
            .as_deref()
            .map(Path::new)
            .filter(|directory| directory.is_dir())
            .unwrap_or(&home);
        let command = shell::command(&shell, directory, request.command.as_deref());
        self.sessions.start(command, size, self.events.clone())
    }
}
