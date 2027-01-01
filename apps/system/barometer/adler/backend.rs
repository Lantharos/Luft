mod settings;

use std::thread;
use std::time::Duration;

use barometer_lib::{Details, Monitor, Reading, Signal, Target, details, open_app};
use luft_app::Activation;
use luft_i18n::{Localizer, localizer};
use serde::{Deserialize, Serialize};

use crate::Sender;
use settings::Settings;

pub static BAROMETER: Localizer = localizer!("../system/barometer/locales", ["barometer"]);

/// Opens Barometer at an app, as the taskbar's menu does.
const SHOW: &str = "barometer:";

/// Something to do that can fail or take a while, such as when it asks for a password.
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Request {
    Signal { target: Target, signal: Signal },
    Stop { app: String },
    Priority { target: Target, nice: i32 },
    Open { app: String, token: Option<String> },
    Details { pid: u32 },
}

#[derive(Deserialize)]
struct Asked {
    id: u32,
    #[serde(flatten)]
    request: Request,
}

#[derive(Serialize)]
struct Answer {
    id: u32,
    error: Option<String>,
    details: Option<Details>,
}

fn carry_out(monitor: &Monitor, request: Request) -> Result<Option<Details>, String> {
    match request {
        Request::Signal { target, signal } => monitor.signal(&target, signal)?,
        Request::Stop { app } => monitor.stop(&app)?,
        Request::Priority { target, nice } => monitor.set_priority(&target, nice)?,
        Request::Open { app, token } => open_app(&app, token.as_deref())?,
        Request::Details { pid } => return details(pid).map(Some),
    }
    Ok(None)
}

fn answer(out: Sender, monitor: Monitor, Asked { id, request }: Asked) {
    thread::spawn(move || {
        let (details, error) = match carry_out(&monitor, request) {
            Ok(details) => (details, None),
            Err(error) => (None, Some(error)),
        };
        out.send("barometer.answer", &Answer { id, error, details });
    });
}

fn change(out: &Sender, monitor: &Monitor, settings: &Settings) {
    out.send("barometer.settings", settings);
    monitor.set_interval(Duration::from_millis(settings.interval));
    if let Err(error) = settings.save() {
        eprintln!("Couldn't keep Barometer's settings: {error}");
    }
}

fn handle(out: &Sender, monitor: &Monitor, topic: &str, json: &str) -> serde_json::Result<()> {
    match topic {
        "barometer.view" => monitor.view(serde_json::from_str(json)?),
        "barometer.settings" => change(out, monitor, &serde_json::from_str(json)?),
        "barometer.request" => answer(out.clone(), monitor.clone(), serde_json::from_str(json)?),
        _ => {}
    }
    Ok(())
}

pub fn arguments() -> Vec<String> {
    Activation::current_process().arguments().to_vec()
}

pub fn activate(out: &Sender, arguments: Vec<String>) {
    if let Some(app) = arguments.iter().find_map(|one| one.strip_prefix(SHOW)) {
        out.send("barometer.show", &serde_json::json!({ "app": app }));
    }
}

pub fn start(out: Sender, arguments: Vec<String>) -> impl FnMut(&str, &str) {
    let settings = Settings::load();
    out.send("barometer.settings", &settings);
    activate(&out, arguments);
    barometer_lib::raise_file_limit();
    let readings = out.clone();
    let monitor =
        Monitor::start(
            Duration::from_millis(settings.interval),
            move |reading| match reading {
                Reading::Devices(devices) => readings.send("barometer.devices", devices),
                Reading::Tick(tick) => readings.send("barometer.tick", tick),
                Reading::Tasks(tasks) => readings.send("barometer.tasks", &tasks),
                Reading::Waits(waits) => readings.send("barometer.waits", waits),
            },
        )
        .expect("Barometer needs /proc to run");
    move |topic, json| {
        if let Err(error) = handle(&out, &monitor, topic, json) {
            eprintln!("Barometer can't read {topic}: {error}");
        }
    }
}
