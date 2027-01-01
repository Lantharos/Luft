mod library;
mod requests;
mod screen;

use luft_i18n::{Localizer, localizer};
use luft_machines::client;
use serde::Deserialize;

use crate::Sender;
use library::Library;
use screen::Stage;

pub static TERRARIUM: Localizer = localizer!("../system/terrarium/locales", ["terrarium"]);

const ALONE: &str = "--machine";

/// A machine with a window of its own.
#[derive(Deserialize)]
pub struct Alone {
    pub id: String,
    pub name: String,
}

pub fn alone() -> Option<Alone> {
    let mut arguments = std::env::args().skip(1);
    (arguments.next()? == ALONE).then_some(())?;
    Some(Alone {
        id: arguments.next()?,
        name: arguments.next()?,
    })
}

#[derive(Deserialize)]
struct PopOut {
    #[serde(flatten)]
    machine: Alone,
    token: Option<String>,
}

/// Opens a window for one machine. It has a program of its own, so it stays when this one closes.
fn pop_out(PopOut { machine, token }: PopOut) {
    luft_app::spawn(async move {
        let mut window = tokio::process::Command::new("/proc/self/exe");
        window.args([ALONE, &machine.id, &machine.name]);
        if let Some(token) = token {
            window.env("XDG_ACTIVATION_TOKEN", token);
        }
        if let Err(error) = window.status().await {
            eprintln!("Terrarium couldn't open another window: {error}");
        }
    });
}

fn watch(watching: bool) {
    luft_app::spawn(async move {
        let answer = if watching {
            client::watch().await
        } else {
            client::unwatch().await
        };
        if let Err(refused) = answer {
            eprintln!("Terrarium can't keep its pictures of the machines fresh: {refused}");
        }
    });
}

pub fn start(out: Sender, only: Option<String>) -> impl FnMut(&str, &str) {
    out.send("terrarium.alone", &only);
    let stage = Stage::start(out.clone());
    let library = Library::follow(out.clone(), only);
    move |topic, json| {
        let taken = match topic {
            "terrarium.request" => {
                serde_json::from_str(json).map(|asked| requests::answer(out.clone(), asked))
            }
            "terrarium.show" => serde_json::from_str(json).map(|machine| stage.show(machine)),
            "terrarium.look" => serde_json::from_str(json).map(|look| library.look_at(look)),
            "terrarium.snapshots" => {
                serde_json::from_str(json).map(|wanted| library.show_snapshots(wanted))
            }
            "terrarium.follow" => {
                library.start();
                Ok(())
            }
            "terrarium.watch" => serde_json::from_str(json).map(watch),
            "terrarium.popOut" => serde_json::from_str(json).map(pop_out),
            _ => Ok(()),
        };
        if let Err(error) = taken {
            eprintln!("Terrarium can't read {topic}: {error}");
        }
    }
}
