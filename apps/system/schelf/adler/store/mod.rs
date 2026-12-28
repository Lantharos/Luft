#[path = "../management/extensions.rs"]
mod extensions;
#[path = "../management/files.rs"]
mod files;
#[path = "../management/preferences.rs"]
mod preferences;
#[path = "../management/sources.rs"]
mod sources;

mod catalog;
mod media;
pub mod operations;

use crate::Sender;
use luft_software::task::Cancel;
use schelf_core::store::{
    self,
    invited::{self, signin},
};
use serde::Serialize;
use serde_json::{Value, json};

fn result(value: Result<impl Serialize, String>) -> Value {
    match value {
        Ok(data) => json!({"data":data}),
        Err(error) => json!({"error":error}),
    }
}

pub fn start(out: Sender) -> impl FnMut(&str, &str) {
    store::identify(store::Client::App);
    let preview = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    out.send("schelf.preview", &preview);
    let paths = files::arguments();
    out.send("schelf.files", &paths);
    let mut extensions = extensions::start(out.clone());
    let mut image = media::loader(out.clone());
    let (tx, rx) = std::sync::mpsc::channel::<(String, Value, Cancel)>();
    let mut cancel = Cancel::default();

    std::thread::spawn(move || {
        let mut parcels = std::collections::HashMap::new();
        let mut apps = Vec::new();
        let mut jobs = operations::Jobs::new();
        let mut sequence = 0;
        let mut pending = sources::Pending::default();

        while let Ok((topic, arg, token)) = rx.recv() {
            let id = arg.as_str().unwrap_or_default();
            match topic.as_str() {
                "schelf.inventory" => apps = operations::inventory(&out, &mut jobs),
                "schelf.preferences" => out.send(
                    "schelf.preferences",
                    &preferences::handle(&apps, &arg, preview),
                ),
                "schelf.parcel" => {
                    let index = arg.as_u64().unwrap_or_default() as usize;
                    if let Some(path) = paths.get(index) {
                        let key = format!("file/{index}");
                        parcels.remove(&key);
                        let mut reply = result(files::Parcel::inspect(path).map(|parcel| {
                            let file = parcel.details().clone();
                            parcels.insert(key, parcel);
                            file
                        }));
                        reply["index"] = json!(index);
                        out.send("schelf.parcel", &reply);
                    }
                }
                "schelf.browse" => {
                    let section = arg["section"].as_str().unwrap_or_default();
                    let query = arg["query"].as_str().unwrap_or_default();
                    let shown = arg["limit"].as_u64().unwrap_or(36) as usize;
                    let collection = catalog::browse(section, query);
                    let mut more = false;
                    let mut reply = result(collection.map(|mut items| {
                        more = items.len() > shown;
                        items.truncate(shown);
                        items
                    }));
                    reply["more"] = json!(more);
                    reply["section"] = json!(section);
                    reply["query"] = json!(query);
                    out.send("schelf.results", &reply);
                }
                "schelf.product" => {
                    sequence += 1;
                    let mut reply = result(catalog::detail(id, sequence, &mut jobs));
                    reply["id"] = json!(id);
                    out.send("schelf.detail", &reply);
                }
                "schelf.sources" => sources::list(&out, &mut jobs),
                _ if preview => (),
                "schelf.inspect" => out.send("schelf.inspected", &result(pending.inspect(id))),
                "schelf.trust" => {
                    let response = pending.trust(arg.as_u64().unwrap_or_default());
                    if response.is_ok() {
                        sources::list(&out, &mut jobs);
                    }
                    out.send("schelf.trusted", &result(response));
                }
                "schelf.check" => operations::check(&out, &mut jobs),
                "schelf.channel" => {
                    let id = arg["id"].as_str().unwrap_or_default();
                    let channel = arg["channel"].as_str().unwrap_or_default();
                    sequence += 1;
                    let mut reply = result(
                        store::listing::channel::follow(id, channel)
                            .and_then(|()| catalog::detail(id, sequence, &mut jobs)),
                    );
                    reply["id"] = json!(id);
                    out.send("schelf.detail", &reply);
                }
                "schelf.run" => {
                    let plan = if let Some(parcel) = parcels.get(id) {
                        parcel.approved()
                    } else {
                        jobs.get(id)
                            .cloned()
                            .ok_or_else(luft_software::http::missing)
                    };
                    match plan {
                        Ok(plan) => operations::run(out.clone(), plan, token),
                        Err(error) => out.send("schelf.finished", &json!({"error":error})),
                    }
                }
                "schelf.account" => out.send("schelf.profile", &result(Ok(invited::state()))),
                "schelf.signin" => out.send("schelf.approval", &result(signin::start())),
                "schelf.poll" => {
                    let state = signin::poll(arg.as_u64().unwrap_or(5000));
                    if matches!(state, Ok(signin::SignIn::Approved { .. })) {
                        out.send("schelf.profile", &result(Ok(invited::state())));
                    }
                    out.send("schelf.signin-state", &result(state));
                }
                "schelf.abort" => signin::cancel(),
                "schelf.signout" => out.send("schelf.profile", &result(invited::sign_out())),
                _ => (),
            }
        }
    });
    move |topic, json| {
        if topic == "schelf.cancel" {
            cancel.cancel();
        } else if let Ok(arg) = serde_json::from_str::<Value>(json) {
            if topic == "schelf.extensions" {
                if arg.is_boolean() || !preview {
                    extensions(arg);
                }
            } else if topic == "schelf.image" {
                if let Value::String(url) = arg {
                    image(url);
                }
            } else {
                if topic == "schelf.run" {
                    cancel = Cancel::default();
                }
                let _ = tx.send((topic.into(), arg, cancel.clone()));
            }
        }
    }
}
