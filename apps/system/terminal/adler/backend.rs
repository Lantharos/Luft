mod engine;
mod launch;
mod links;
mod look;
mod notice;
mod session;
mod settings;
mod shell;
mod status;

use std::cell::RefCell;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::rc::Rc;

use luft_app::Activation;
use luft_i18n::{Localizer, localizer};
use serde::{Deserialize, Serialize};

use crate::Sender;
use engine::Size;
use launch::LaunchRequest;
use links::Links;
use look::{Desktop, Shades, Wallpaper};
use session::{Request, Session};
use settings::Settings;
use status::Report;

pub static TERMINAL: Localizer = localizer!("../system/terminal/locales", ["terminal", "desktop"]);

thread_local! {
    static LAUNCHES: Launches = Launches::default();
}

/// What the window was asked to open, each once.
#[derive(Default)]
struct Launches(RefCell<Vec<Launch>>);

#[derive(Clone, Serialize)]
struct Launch {
    count: usize,
    #[serde(flatten)]
    request: LaunchRequest,
}

impl Launches {
    fn add(&self, out: &Sender, arguments: &[String]) {
        let request = arguments
            .first()
            .and_then(|request| serde_json::from_str(request).ok())
            .unwrap_or_default();
        let mut launches = self.0.borrow_mut();
        let count = launches.len() + 1;
        launches.push(Launch { count, request });
        out.send("terminal.launches", &*launches);
    }
}

pub fn arguments() -> Vec<String> {
    let request = LaunchRequest::parse(&Activation::current_process());
    vec![serde_json::to_string(&request).expect("a launch is plain text")]
}

pub fn activate(out: &Sender, arguments: Vec<String>) {
    LAUNCHES.with(|launches| launches.add(out, &arguments));
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Open {
    id: u32,
    directory: Option<String>,
    command: Option<Vec<String>>,
    columns: u16,
    rows: u16,
    cell: [u32; 2],
    scale: f32,
}

#[derive(Deserialize)]
struct Asked {
    id: u32,
    #[serde(flatten)]
    request: Request,
}

#[derive(Deserialize)]
struct Given {
    id: u32,
    text: String,
}

#[derive(Deserialize)]
struct Closing {
    count: u32,
    ids: Vec<u32>,
}

/// The programs that would stop if some terminals closed.
#[derive(Serialize)]
struct Busy {
    count: u32,
    programs: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct System {
    home: String,
    shells: Vec<String>,
    default_shell: String,
}

fn home() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
}

struct Terminals {
    out: Sender,
    report: Report,
    desktop: Desktop,
    settings: RefCell<Settings>,
    sessions: RefCell<HashMap<u32, Session>>,
    links: Links,
}

impl Terminals {
    fn dress(&self) {
        let look = self.desktop.look(&self.settings.borrow());
        self.out
            .send("terminal.colors", &Shades::from(&look.colors));
        for session in self.sessions.borrow().values() {
            session.dress(look.clone());
        }
    }

    fn change(&self, settings: Settings) {
        if let Err(error) = settings.save() {
            eprintln!("Couldn't keep Terminal's settings: {error}");
        }
        self.out.send("terminal.settings", &settings);
        self.settings.replace(settings);
        self.dress();
    }

    fn open(&self, open: Open) {
        let settings = self.settings.borrow();
        let shell = settings
            .shell
            .as_ref()
            .map(PathBuf::from)
            .filter(|shell| shell.is_file())
            .unwrap_or_else(shell::default_shell);
        let directory = open
            .directory
            .as_deref()
            .map(Path::new)
            .filter(|directory| directory.is_dir())
            .map_or_else(home, Path::to_owned);
        let command = shell::command(&shell, &directory, open.command.as_deref());
        let size = Size {
            columns: open.columns,
            rows: open.rows,
            cell: open.cell,
            scale: open.scale,
        };
        self.report.add(open.id);
        let look = self.desktop.look(&settings);
        let (out, report) = (self.out.clone(), self.report.clone());
        match Session::start(open.id, command, size, look, out, report) {
            Ok(session) => drop(self.sessions.borrow_mut().insert(open.id, session)),
            Err(error) => self.report.failed(open.id, error.to_string()),
        }
    }

    fn request(&self, asked: Asked) {
        if let Some(session) = self.sessions.borrow().get(&asked.id) {
            session.request(asked.request);
        }
    }

    fn give_clipboard(&self, given: Given) {
        if let Some(session) = self.sessions.borrow().get(&given.id) {
            session.give_clipboard(given.text);
        }
    }

    fn close(&self, id: u32) {
        self.sessions.borrow_mut().remove(&id);
        self.report.forget(id);
    }

    fn busy(&self, closing: Closing) {
        let sessions = self.sessions.borrow();
        let programs = closing
            .ids
            .iter()
            .filter_map(|id| sessions.get(id)?.foreground.name())
            .collect();
        let count = closing.count;
        self.out.send("terminal.busy", &Busy { count, programs });
    }

    fn handle(&self, topic: &str, json: &str) -> serde_json::Result<()> {
        match topic {
            "terminal.open" => self.open(serde_json::from_str(json)?),
            "terminal.request" => self.request(serde_json::from_str(json)?),
            "terminal.clipboard" => self.give_clipboard(serde_json::from_str(json)?),
            "terminal.close" => self.close(serde_json::from_str(json)?),
            "terminal.closing" => self.busy(serde_json::from_str(json)?),
            "terminal.settings" => self.change(serde_json::from_str(json)?),
            "terminal.link" => self
                .links
                .follow(self.out.clone(), serde_json::from_str(json)?),
            "terminal.notify" => notice::send(self.out.clone(), serde_json::from_str(json)?),
            _ => {}
        }
        Ok(())
    }
}

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    engine::pictures::read_png().expect("no terminal was made yet");
    let settings = Settings::load();
    out.send("terminal.settings", &settings);
    out.send(
        "terminal.system",
        &System {
            home: home().to_string_lossy().into_owned(),
            shells: shell::available_shells(),
            default_shell: shell::default_shell().to_string_lossy().into_owned(),
        },
    );
    out.send("terminal.wallpaper", &Wallpaper::current());
    let terminals = Rc::new(Terminals {
        report: Report::new(out.clone()),
        out: out.clone(),
        desktop: Desktop::new(),
        settings: RefCell::new(settings),
        sessions: RefCell::default(),
        links: Links::default(),
    });
    terminals.dress();
    let dressed = Rc::downgrade(&terminals);
    terminals.desktop.on_change(move || {
        if let Some(terminals) = dressed.upgrade() {
            terminals.dress();
        }
    });
    activate(&out, arguments);
    move |topic, json| {
        if let Err(error) = terminals.handle(topic, json) {
            eprintln!("Terminal can't read {topic}: {error}");
        }
    }
}
