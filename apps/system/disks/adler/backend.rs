use disks_lib::{Disks, Event, Request};
use luft_app::{Activation, spawn};
use luft_i18n::{Localizer, localizer};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Sender;

pub static DISKS: Localizer = localizer!(
    "../system/disks/locales",
    ["disks", "editor", "space", "systems"]
);

#[derive(Deserialize)]
struct Asked {
    ticket: u32,
    #[serde(flatten)]
    request: Request,
}

#[derive(Serialize)]
struct Answer {
    ticket: u32,
    value: Option<Value>,
    error: Option<String>,
}

pub fn arguments() -> Vec<String> {
    let launch = Activation::current_process();
    vec![serde_json::to_string(&launch).expect("a launch is plain text")]
}

pub fn activate(out: &Sender, arguments: Vec<String>) {
    let Some(launch) = arguments
        .first()
        .and_then(|launch| serde_json::from_str::<Activation>(launch).ok())
    else {
        return;
    };
    let out = out.clone();
    spawn(async move {
        match disks_lib::launch(&launch).await {
            Ok(launch) => out.send("disks.launch", &launch),
            Err(error) => eprintln!("Disks can't tell what to open: {error}"),
        }
    });
}

fn answer(out: Sender, disks: Disks, Asked { ticket, request }: Asked) {
    spawn(async move {
        let (value, error) = match disks.carry_out(request).await {
            Ok(value) => (Some(value), None),
            Err(error) => (None, Some(error)),
        };
        out.send(
            "disks.answer",
            &Answer {
                ticket,
                value,
                error,
            },
        );
    });
}

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    let events = out.clone();
    let disks = Disks::watch(move |event| match event {
        Event::Drives(snapshot) => events.send("disks.drives", &snapshot.drives),
        Event::Formats(formats) => events.send("disks.formats", &formats),
        Event::Systems(systems) => events.send("disks.systems", &systems),
        Event::Interrupted(moves) => events.send("disks.interrupted", &moves),
        Event::Protection(protection) => events.send("disks.protection", &protection),
        Event::Image(progress) => events.send("disks.image", &progress),
        Event::Move(progress) => events.send("disks.move", &progress),
        Event::Space(update) => events.send("disks.space", &update),
        Event::Removing(step) => events.send("disks.removing", &step),
    });
    out.send("disks.sysroot", &disks_lib::sysroot());
    activate(&out, arguments);
    move |topic, json| {
        if topic != "disks.request" {
            return;
        }
        match serde_json::from_str(json) {
            Ok(asked) => answer(out.clone(), disks.clone(), asked),
            Err(error) => eprintln!("Disks can't read a request: {error}"),
        }
    }
}
