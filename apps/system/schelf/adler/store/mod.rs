#[path = "../developer/dashboard.rs"]
mod dashboard;
#[path = "../management/extensions.rs"]
mod extensions;
#[path = "../management/files.rs"]
mod files;
#[path = "../permissions/mod.rs"]
mod options;
#[path = "../permissions/policy.rs"]
mod policy;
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

enum Message {
    Command(String, Value, Cancel),
    Policy(Box<luft_policy::Policy>),
    Listing(Box<catalog::Alternative>),
}

pub fn start(out: Sender) -> impl FnMut(&str, &str) {
    let preview = std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory");
    out.send("schelf.preview", &preview);
    if !preview {
        operations::start(out.clone());
    }
    if let Some(route) = std::env::args_os().skip(1).find_map(|arg| {
        percent_encoding::percent_decode_str(arg.to_str()?.strip_prefix("schelf:")?)
            .decode_utf8()
            .ok()
            .map(|value| value.into_owned())
    }) {
        out.send("schelf.route", &route);
    }
    let paths = files::arguments();
    out.send("schelf.files", &paths);
    let mut extensions = extensions::start(out.clone());
    let mut image = media::loader(out.clone());
    let search = catalog::packages(out.clone());
    let (tx, rx) = std::sync::mpsc::channel::<Message>();
    let mut cancel = Cancel::default();
    let notify = tx.clone();
    policy::watch(move |policy| notify.send(Message::Policy(Box::new(policy))).is_ok());
    let ready = tx.clone();
    let alternatives = catalog::alternatives(move |listing| {
        let _ = ready.send(Message::Listing(Box::new(listing)));
    });

    std::thread::spawn(move || {
        let mut parcels = std::collections::HashMap::new();
        let mut apps = Vec::new();
        let mut jobs = operations::Jobs::new();
        let mut sequence = 0;
        let mut pending = sources::Pending::default();
        let mut policy = luft_policy::Policy::load();
        policy::publish(&out, &policy, &jobs, &parcels);
        out.send(
            "schelf.unavailable",
            &schelf_core::library::system::unavailable(),
        );

        let mut current_file = None;
        while let Ok(message) = rx.recv() {
            let (topic, arg, token) = match message {
                Message::Command(topic, arg, token) => (topic, arg, token),
                Message::Policy(current) => {
                    if *current == policy {
                        continue;
                    }
                    policy = *current;
                    policy::publish(&out, &policy, &jobs, &parcels);
                    continue;
                }
                Message::Listing(listing) => {
                    if Some(&listing.key) == current_file.as_ref() {
                        jobs.insert(listing.key, listing.plan);
                        policy::publish(&out, &policy, &jobs, &parcels);
                        out.send("schelf.alternative", &listing.page);
                    }
                    continue;
                }
            };
            let id = arg.as_str().unwrap_or_default();
            match topic.as_str() {
                "schelf.inventory" => apps = operations::inventory(&out, &mut jobs),
                "schelf.options" => out.send(
                    "schelf.options",
                    &options::request(&mut apps, &arg, preview),
                ),
                "schelf.preferences" => out.send(
                    "schelf.preferences",
                    &preferences::handle(&apps, &arg, preview),
                ),
                "schelf.parcel" => {
                    let index = arg.as_u64().unwrap_or_default() as usize;
                    if let Some(path) = paths.get(index) {
                        let key = format!("file/{index}");
                        parcels.remove(&key);
                        if let Some(previous) = current_file.take() {
                            jobs.remove(&previous);
                        }

                        let mut reply = result(files::Parcel::inspect(path).map(|parcel| {
                            let mut file = parcel.details().clone();
                            if let Some(id) = parcel.listing_id() {
                                sequence += 1;
                                let plan = format!("{key}/{sequence}");
                                alternatives(plan.clone(), id.to_owned());
                                file["listingKey"] = json!(plan);
                                current_file = Some(plan);
                            }
                            parcels.insert(key, parcel);
                            file
                        }));
                        reply["index"] = json!(index);
                        out.send("schelf.parcel", &reply);
                    }
                }
                "schelf.discover" => {
                    let sender = out.clone();
                    std::thread::spawn(move || {
                        sender.send("schelf.discovery", &result(catalog::discover()))
                    });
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
                "schelf.launch" => {
                    if let Some(app) = apps.iter().find(|app| app.key == id)
                        && let Some(desktop) = app.desktop.clone()
                    {
                        let sender = out.clone();
                        let source = app.source;
                        let name = app.name.clone();
                        luft_dbus::runtime::spawn(async move {
                            let mut reply = result(schelf_lib::native::open(desktop, source).await);
                            reply["name"] = json!(name);
                            sender.send("schelf.opened", &reply);
                        });
                    }
                }
                "schelf.program" => {
                    let response = parcels
                        .get(id)
                        .ok_or_else(luft_software::http::missing)
                        .and_then(files::Parcel::run);
                    let mut reply = result(response);
                    reply["key"] = json!(id);
                    out.send("schelf.program", &reply);
                }
                "schelf.stop" => operations::stop(arg.as_u64().unwrap_or_default()),
                "schelf.dashboard" => out.send("schelf.dashboard", &dashboard::request(&arg)),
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
                    let id = arg["key"].as_str().unwrap_or_default();
                    let plan = if let Some(parcel) = parcels.get(id) {
                        parcel.approved()
                    } else {
                        jobs.get(id)
                            .cloned()
                            .ok_or_else(luft_software::http::missing)
                    };
                    match plan {
                        Ok(plan) => operations::run(
                            &out,
                            plan,
                            token,
                            id,
                            arg["title"].as_str().unwrap_or_default(),
                        ),
                        Err(error) => out.send("schelf.finished", &json!({"error":error})),
                    }
                }
                "schelf.refreshAccount" | "schelf.dismiss" => {
                    let refreshed = if topic == "schelf.dismiss" {
                        invited::follows::dismiss()
                    } else {
                        invited::refresh()
                    };
                    let mut reply = result(Ok(invited::state()));
                    if let Err(error) = refreshed {
                        reply["error"] = json!(error);
                    }
                    out.send("schelf.profile", &reply);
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
            if matches!(
                topic.as_str(),
                "schelf.inventory"
                    | "schelf.product"
                    | "schelf.parcel"
                    | "schelf.channel"
                    | "schelf.check"
            ) {
                policy::publish(&out, &policy, &jobs, &parcels);
            }
        }
    });
    move |topic, json| {
        if topic == "schelf.cancel" {
            cancel.cancel();
            operations::cancel_active();
        } else if let Ok(arg) = serde_json::from_str::<Value>(json) {
            if topic == "schelf.browse" && arg["limit"].is_null() {
                search(arg["query"].as_str().unwrap_or_default().to_owned());
            }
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
                let _ = tx.send(Message::Command(topic.into(), arg, cancel.clone()));
            }
        }
    }
}
