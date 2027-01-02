use std::cell::RefCell;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use adler::{App, State, Topic, command};
use serde::Serialize;

use super::engine::Size;
use super::look::{Desktop, SHADES, Shades};
use super::opening::Opening;
use super::session::{Running, Session};
use super::settings::{SETTINGS, Settings};
use super::shell;
use super::status::Report;

/// What this computer has for terminals.
pub static SYSTEM: Topic<System> = Topic::new("system").from_setup();

#[derive(Serialize, adler::Type)]
#[serde(rename_all = "camelCase")]
pub struct System {
    home: String,
    shells: Vec<String>,
    default_shell: String,
}

impl System {
    pub fn current() -> Self {
        Self {
            home: home().to_string_lossy().into_owned(),
            shells: shell::available_shells(),
            default_shell: shell::default_shell().to_string_lossy().into_owned(),
        }
    }
}

fn home() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
}

/// Every terminal in the window, each under the number the interface gave it.
pub struct Terminals {
    pub app: App,
    pub report: Report,
    pub desktop: Desktop,
    pub settings: RefCell<Settings>,
    pub sessions: RefCell<HashMap<u32, Session>>,
}

impl Terminals {
    /// Gives every terminal the colours and settings of now.
    pub fn dress(&self) {
        let look = self.desktop.look(&self.settings.borrow());
        self.app.send(&SHADES, &Shades::from(&look.colors));
        for session in self.sessions.borrow().values() {
            let look = look.clone();
            session.ask(move |terminal| terminal.engine.dress(look));
        }
    }

    pub fn change(&self, settings: Settings) -> Result<(), String> {
        self.app.send(&SETTINGS, &settings);
        let saved = settings.save();
        self.settings.replace(settings);
        self.dress();
        saved
    }

    /// Has a terminal do something on its own thread, unless it's gone.
    pub fn ask(
        &self,
        id: u32,
        ask: impl FnOnce(&mut Running) -> libghostty_vt::error::Result<()> + Send + 'static,
    ) {
        if let Some(session) = self.sessions.borrow().get(&id) {
            session.ask(ask);
        }
    }

    fn shell(&self) -> PathBuf {
        let chosen = self.settings.borrow().shell.as_ref().map(PathBuf::from);
        chosen
            .filter(|shell| shell.is_file())
            .unwrap_or_else(shell::default_shell)
    }
}

#[command]
pub fn open_terminal(terminals: State<Terminals>, id: u32, opening: Opening, size: Size) {
    let shell = terminals.shell();
    let directory = opening
        .directory
        .as_deref()
        .map(Path::new)
        .filter(|directory| directory.is_dir())
        .map_or_else(home, Path::to_owned);
    let command = move || shell::command(&shell, &directory, opening.command.as_deref());
    terminals.report.add(id);
    let look = terminals.desktop.look(&terminals.settings.borrow());
    let (app, report) = (terminals.app.clone(), terminals.report.clone());
    match Session::start(id, command, size, look, app, report) {
        Ok(session) => drop(terminals.sessions.borrow_mut().insert(id, session)),
        Err(error) => terminals.report.failed(id, error.to_string()),
    }
}

#[command]
pub fn close_terminal(terminals: State<Terminals>, id: u32) {
    terminals.sessions.borrow_mut().remove(&id);
    terminals.report.forget(id);
}

/// The programs that would stop if these terminals closed.
#[command]
pub fn programs_in(terminals: State<Terminals>, ids: Vec<u32>) -> Vec<String> {
    let sessions = terminals.sessions.borrow();
    ids.iter()
        .filter_map(|id| sessions.get(id)?.program())
        .collect()
}
