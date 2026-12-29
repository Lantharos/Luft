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

struct Commands {
    sender: std::sync::mpsc::Sender<Message>,
    policy: tokio::task::JoinHandle<()>,
}

impl Drop for Commands {
    fn drop(&mut self) {
        self.policy.abort();
        let _ = self.sender.send(Message::Close);
    }
}

enum Message {
    Close,
    Command(String, Value, Cancel),
    Policy(Box<luft_policy::Policy>),
    Listing(Box<catalog::Alternative>),
    Updates(Value, operations::Jobs),
}

pub fn start(
    out: Sender,
    installer: Option<schelf_lib::native::Installing>,
    preview: bool,
) -> impl FnMut(&str, &str) {
    out.send("schelf.preview", &preview);
    let client = (!preview).then(|| operations::start(out.clone()));
    let active = client.clone();
    out.send("schelf.installer", &installer);
    let mut extensions = extensions::start(out.clone());
    let mut image = media::loader(out.clone());
    let search = catalog::packages(out.clone());
    let (tx, rx) = std::sync::mpsc::channel::<Message>();
    let mut cancel = Cancel::default();
    let notify = tx.clone();
    let watch = policy::watch(move |policy| notify.send(Message::Policy(Box::new(policy))).is_ok());
    let ready = tx.clone();
    let alternatives = catalog::alternatives(move |listing| {
        let _ = ready.send(Message::Listing(Box::new(listing)));
    });

    let commands = Commands {
        sender: tx,
        policy: watch,
    };
    std::thread::spawn(move || {
        let mut parcels = std::collections::HashMap::new();
        let mut apps = Vec::new();
        let mut jobs = operations::Jobs::new();
        let mut sequence = 0;
        let mut revision = 0_u64;
        let mut pending = sources::Pending::default();
        let mut policy = luft_policy::Policy::load();
        policy::publish(&out, &policy, &jobs, &parcels);
        if !preview && installer.is_none() {
            out.send("schelf.profile", &result(Ok(invited::state())));
        }
        out.send(
            "schelf.unavailable",
            &schelf_core::library::system::unavailable(),
        );

        let mut current_file = None;
        while let Ok(message) = rx.recv() {
            let (topic, arg, token) = match message {
                Message::Close => break,
                Message::Command(topic, arg, token) => (topic, arg, token),
                Message::Policy(current) => {
                    if *current == policy {
                        continue;
                    }
                    policy = *current;
                    policy::publish(&out, &policy, &jobs, &parcels);
                    continue;
                }
                Message::Updates(mut reply, plans) => {
                    revision += 1;
                    reply["revision"] = json!(revision);
                    jobs.retain(|key, _| !key.starts_with("update/"));
                    jobs.extend(plans);
                    policy::publish(&out, &policy, &jobs, &parcels);
                    out.send("schelf.updates", &reply);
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
                    &preferences::handle(&apps, &arg, preview, &policy),
                ),
                "schelf.parcel" => {
                    if let Some(file) = &installer {
                        let key = "file/local".to_owned();
                        parcels.remove(&key);
                        if let Some(previous) = current_file.take() {
                            jobs.remove(&previous);
                        }

                        let reply = result(
                            files::Parcel::inspect(std::path::Path::new(&file.path)).map(
                                |parcel| {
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
                                },
                            ),
                        );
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
                "schelf.refresh" => {
                    let sender = out.clone();
                    std::thread::spawn(move || {
                        let refreshed = if arg == true {
                            store::refresh().is_ok()
                        } else {
                            let _ = store::check_revocations();
                            false
                        };
                        sender.send("schelf.refreshed", &json!({"catalog":refreshed}));
                    });
                }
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
                "schelf.update" => {
                    let id = arg["key"].as_str().unwrap_or_default();
                    if arg["revision"] == revision
                        && id.starts_with("update/")
                        && let Some(plan) = jobs.get(id)
                        && plan.job.allowed_by(&policy)
                        && let Err(error) = operations::enqueue_update(
                            client.as_deref().expect("active operation queue"),
                            plan.clone(),
                            &jobs,
                            id,
                            arg["title"].as_str().unwrap_or_default(),
                        )
                    {
                        out.send(
                            "schelf.updateError",
                            &json!({"revision":revision, "error":error}),
                        );
                    }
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
                            client.as_deref().expect("active operation queue"),
                            plan,
                            &jobs,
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
                "schelf.inventory" | "schelf.product" | "schelf.parcel" | "schelf.channel"
            ) {
                policy::publish(&out, &policy, &jobs, &parcels);
            }
        }
    });
    move |topic, json| {
        if topic == "schelf.cancel" {
            cancel.cancel();
            if let Some(client) = &active {
                client.stop();
            }
        } else if let Ok(arg) = serde_json::from_str::<Value>(json) {
            if topic == "schelf.browse" && arg["limit"].is_null() {
                search(arg["query"].as_str().unwrap_or_default().to_owned());
            }
            if topic == "schelf.check" && !preview {
                let sender = commands.sender.clone();
                luft_dbus::runtime::spawn(async move {
                    let (reply, plans) = operations::check().await;
                    let _ = sender.send(Message::Updates(reply, plans));
                });
            } else if topic == "schelf.extensions" {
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
                let _ = commands
                    .sender
                    .send(Message::Command(topic.into(), arg, cancel.clone()));
            }
        }
    }
}
