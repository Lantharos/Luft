use std::collections::HashMap;
use std::sync::OnceLock;

use keyboards_lib::{Keyboards, Request, watch_sources};
use luft_app::{Activation, settings};
use luft_i18n::{Localizer, localizer};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Sender;

pub static KEYBOARDS: Localizer = localizer!("../system/keyboards/locales", ["keyboards"]);

static RUNNING: OnceLock<Keyboards> = OnceLock::new();

const SHAPES: &str = "keyboards/shapes.json";

/// The shape of keyboard each layout was last shown on.
type Shapes = HashMap<String, String>;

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
    let Some(keyboards) = RUNNING.get() else {
        return;
    };
    let Some(activation) = arguments
        .first()
        .and_then(|launch| serde_json::from_str::<Activation>(launch).ok())
    else {
        return;
    };
    let out = out.clone();
    keyboards.launch(activation, move |launch| {
        out.send("keyboards.launch", &launch);
    });
}

fn answer(out: Sender, keyboards: &Keyboards, Asked { ticket, request }: Asked) {
    keyboards.carry_out(request, move |answer| {
        let (value, error) = match answer {
            Ok(value) => (Some(value), None),
            Err(error) => (None, Some(error)),
        };
        out.send(
            "keyboards.answer",
            &Answer {
                ticket,
                value,
                error,
            },
        );
    });
}

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    let library = out.clone();
    let keyboards =
        RUNNING.get_or_init(|| Keyboards::start(move |now| library.send("keyboards.library", now)));
    let sources = out.clone();
    let watched = watch_sources(move |now| sources.send("keyboards.sources", &now));
    out.send(
        "keyboards.shapes",
        &settings::load::<Shapes>(SHAPES).unwrap_or_default(),
    );
    activate(&out, arguments);
    move |topic, json| {
        let _ = &watched;
        match topic {
            "keyboards.request" => match serde_json::from_str(json) {
                Ok(asked) => answer(out.clone(), keyboards, asked),
                Err(error) => eprintln!("Keyboards can't read a request: {error}"),
            },
            "keyboards.shapes" => {
                if let Ok(shapes) = serde_json::from_str::<Shapes>(json)
                    && let Err(error) = settings::save(SHAPES, &shapes)
                {
                    eprintln!("Keyboards can't remember the shape of a keyboard: {error}");
                }
            }
            _ => {}
        }
    }
}
