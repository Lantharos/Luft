#[path = "../developer/dashboard.rs"]
mod dashboard;
#[path = "../extensions/service.rs"]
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
mod lane;
mod media;
pub mod operations;
mod state;
mod tint;

use std::sync::Arc;

use crate::Sender;
use schelf_core::store::{
    self,
    invited::{self, signin},
};
use schelf_lib::native::Installing;
use serde::Serialize;
use serde_json::{Value, json};

use lane::{latest, ordered};
use state::Store;

fn result(value: Result<impl Serialize, String>) -> Value {
    match value {
        Ok(data) => json!({"data":data}),
        Err(error) => json!({"error":error}),
    }
}

fn text<'a>(arg: &'a Value, field: &str) -> &'a str {
    arg[field].as_str().unwrap_or_default()
}

fn browse(store: &Store, arg: &Value) {
    let (section, query) = (text(arg, "section"), text(arg, "query"));
    let shown = arg["limit"].as_u64().unwrap_or(36) as usize;
    let mut more = false;
    let mut reply = result(catalog::browse(section, query).map(|mut items| {
        more = items.len() > shown;
        items.truncate(shown);
        items
    }));
    reply["more"] = json!(more);
    reply["section"] = json!(section);
    reply["query"] = json!(query);
    store.out.send("schelf.results", &reply);
}

fn account(store: &Store, topic: &str, arg: &Value) {
    let profile = |reply: &Value| store.out.send("schelf.profile", reply);
    let current = || result(Ok(invited::state()));
    match topic {
        "schelf.refreshAccount" | "schelf.dismiss" => {
            let refreshed = if topic == "schelf.dismiss" {
                invited::follows::dismiss()
            } else {
                invited::refresh()
            };
            let mut reply = current();
            if let Err(error) = refreshed {
                reply["error"] = json!(error);
            }
            profile(&reply);
        }
        "schelf.account" => profile(&current()),
        "schelf.signin" => store.out.send("schelf.approval", &result(signin::start())),
        "schelf.poll" => {
            let state = signin::poll(arg.as_u64().unwrap_or(5000));
            if matches!(state, Ok(signin::SignIn::Approved { .. })) {
                profile(&current());
            }
            store.out.send("schelf.signin-state", &result(state));
        }
        "schelf.abort" => signin::cancel(),
        _ => profile(&result(invited::sign_out())),
    }
}

fn refresh(store: &Store, catalog: &Value) {
    let refreshed = if *catalog == true {
        store::refresh().is_ok()
    } else {
        let _ = store::check_revocations();
        false
    };
    store
        .out
        .send("schelf.refreshed", &json!({"catalog":refreshed}));
}

pub fn start(out: Sender, installer: Option<Installing>, preview: bool) -> impl FnMut(&str, &str) {
    out.send("schelf.preview", &preview);
    let client = (!preview).then(|| operations::start(out.clone()));
    out.send("schelf.installer", &installer);
    if !preview && installer.is_none() {
        out.send("schelf.profile", &result(Ok(invited::state())));
    }
    out.send(
        "schelf.unavailable",
        &schelf_core::library::system::unavailable(),
    );
    let mut extensions = extensions::start(out.clone(), preview);
    let mut image = media::loader(out.clone());
    let store = Arc::new(Store::new(out, client, installer, preview));
    let policy = policy::follow(store.clone());

    let inventory = latest(&store, |store, _: ()| store.take_inventory());
    let products = latest(&store, |store, id: String| store.show_product(&id));
    let results = latest(&store, |store, arg: Value| browse(store, &arg));
    let packages = latest(&store, |store, query: String| {
        catalog::packages(&store.out, &query)
    });
    let alternatives = latest(&store, |store, (plan, id): (String, String)| {
        store.offer_listing(plan, &id)
    });
    let discovery = latest(&store, |store, _: ()| {
        store
            .out
            .send("schelf.discovery", &result(catalog::discover()))
    });
    let refreshes = ordered(&store, |store, catalog: Value| refresh(store, &catalog));
    let settings = ordered(&store, |store, (topic, arg): (String, Value)| {
        match topic.as_str() {
            "schelf.options" => store.change_options(&arg),
            "schelf.preferences" => store.change_preferences(&arg),
            _ => store.follow_channel(text(&arg, "id"), text(&arg, "channel")),
        }
    });
    let installs = ordered(
        &store,
        move |store, (topic, arg): (String, Value)| match topic.as_str() {
            "schelf.parcel" => {
                if let Some(listing) = store.inspect_parcel() {
                    let _ = alternatives.send(listing);
                }
            }
            "schelf.program" => store.run_program(arg.as_str().unwrap_or_default()),
            "schelf.update" => store.update(&arg),
            _ => store.run(&arg),
        },
    );
    let mut pending = sources::Pending::default();
    let sources = ordered(
        &store,
        move |store, (topic, arg): (String, Value)| match topic.as_str() {
            "schelf.sources" => store.list_sources(),
            "schelf.inspect" => store.out.send(
                "schelf.inspected",
                &result(pending.inspect(arg.as_str().unwrap_or_default())),
            ),
            _ => {
                let response = pending.trust(arg.as_u64().unwrap_or_default());
                if response.is_ok() {
                    store.list_sources();
                }
                store.out.send("schelf.trusted", &result(response));
            }
        },
    );
    let accounts = ordered(&store, |store, (topic, arg): (String, Value)| {
        account(store, &topic, &arg)
    });
    let dashboard = ordered(&store, |store, arg: Value| {
        store
            .out
            .send("schelf.dashboard", &dashboard::request(&arg))
    });

    move |topic, json| {
        let _following = &policy;
        let Ok(arg) = serde_json::from_str::<Value>(json) else {
            return;
        };
        let named = |arg| (topic.to_owned(), arg);
        let string = |arg: &Value| arg.as_str().unwrap_or_default().to_owned();
        let _ = match topic {
            "schelf.extensions" => return extensions(arg),
            "schelf.image" | "schelf.tint" => return image(topic, string(&arg)),
            "schelf.inventory" => inventory.send(()).ok(),
            "schelf.product" => products.send(string(&arg)).ok(),
            "schelf.discover" => discovery.send(()).ok(),
            "schelf.browse" => {
                if arg["limit"].is_null() {
                    let _ = packages.send(text(&arg, "query").to_owned());
                }
                results.send(arg).ok()
            }
            "schelf.options" | "schelf.preferences" => settings.send(named(arg)).ok(),
            "schelf.parcel" => installs.send(named(arg)).ok(),
            "schelf.sources" => sources.send(named(arg)).ok(),
            _ if preview => return,
            "schelf.channel" => settings.send(named(arg)).ok(),
            "schelf.program" | "schelf.update" | "schelf.run" => installs.send(named(arg)).ok(),
            "schelf.inspect" | "schelf.trust" => sources.send(named(arg)).ok(),
            "schelf.dashboard" => dashboard.send(arg).ok(),
            "schelf.refresh" => refreshes.send(arg).ok(),
            "schelf.launch" => return store.launch(&string(&arg)),
            "schelf.stop" => return operations::stop(arg.as_u64().unwrap_or_default()),
            "schelf.check" => {
                let store = store.clone();
                luft_dbus::runtime::spawn(async move {
                    let (reply, plans) = operations::check().await;
                    store.offer_updates(reply, plans);
                });
                return;
            }
            "schelf.refreshAccount"
            | "schelf.dismiss"
            | "schelf.account"
            | "schelf.signin"
            | "schelf.poll"
            | "schelf.abort"
            | "schelf.signout" => accounts.send(named(arg)).ok(),
            _ => return,
        };
    }
}
