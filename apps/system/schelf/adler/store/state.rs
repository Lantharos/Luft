use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

use luft_dbus::runtime::block_on;
use luft_policy::Policy;
use luft_software::http::missing;
use luft_software::system::system_packages;
use schelf_core::library::{InstalledApp, Source};
use schelf_core::operations::Job;
use schelf_core::store::{invited, listing::channel};
use schelf_lib::{Installing, Opening};
use serde_json::{Value, json};

use super::files::Parcel;
use super::operations::{self, Client, Jobs, Plan};
use super::{catalog, options, policy, preferences, result, sources, text};
use crate::Sender;

const PARCEL: &str = "file/local";

pub struct State {
    apps: Vec<InstalledApp>,
    parcels: HashMap<String, Parcel>,
    jobs: Jobs,
    listing: Option<String>,
    pages: u64,
    revision: u64,
    policy: Policy,
    profile: Value,
}

/// What one window knows. Slow work happens outside the lock, so nothing waits for it.
pub struct Store {
    pub out: Sender,
    client: Option<Arc<Client>>,
    installer: Option<Installing>,
    preview: bool,
    state: Mutex<State>,
}

impl Store {
    pub fn new(
        out: Sender,
        client: Option<Arc<Client>>,
        installer: Option<Installing>,
        preview: bool,
    ) -> Self {
        let store = Self {
            out,
            client,
            installer,
            preview,
            state: Mutex::new(State {
                apps: Vec::new(),
                parcels: HashMap::new(),
                jobs: Jobs::new(),
                listing: None,
                pages: 0,
                revision: 0,
                policy: Policy::load(),
                profile: Value::Null,
            }),
        };
        store.publish(&store.state());
        store
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap()
    }

    fn publish(&self, state: &State) {
        policy::publish(&self.out, &state.policy, &state.jobs, &state.parcels);
    }

    /// Swaps the plans under a prefix for new ones.
    fn plan(&self, prefix: &str, plans: Jobs) {
        let mut state = self.state();
        state.jobs.retain(|key, _| !key.starts_with(prefix));
        state.jobs.extend(plans);
        self.publish(&state);
    }

    pub fn change_policy(&self, policy: Policy) {
        let mut state = self.state();
        if state.policy != policy {
            state.policy = policy;
            self.publish(&state);
        }
    }

    pub fn show_profile(&self, profile: Value) {
        self.out.send("schelf.profile", &profile);
        self.state().profile = profile;
    }

    /// Looks again at who is signed in and what they were invited to, which any answer of the
    /// store can change.
    pub fn refresh_profile(&self) {
        if self.preview || self.installer.is_some() {
            return;
        }
        let profile = result(Ok(invited::state()));
        if self.state().profile != profile {
            self.show_profile(profile);
        }
    }

    pub fn take_inventory(&self) {
        let apps = schelf_lib::installed();
        let (entries, plans) = operations::inventory(&apps);
        let library = json!(entries);
        self.plan("remove/", plans);
        self.state().apps = apps;
        self.out.send("schelf.library", &library);
        self.refresh_profile();
    }

    pub fn show_front(&self) {
        let apps = self.state().apps.clone();
        self.out
            .send("schelf.discovery", &result(catalog::front(&apps)));
    }

    fn send_page(&self, id: &str, page: Result<(Value, Option<Job>), String>) {
        let reply = page.map(|(mut page, job)| {
            let mut state = self.state();
            state.pages += 1;
            let key = format!("install/{}", state.pages);
            drop(state);
            let mut plans = Jobs::new();
            if let Some(job) = job {
                page["plan"] = json!(key);
                plans.insert(key, Plan::new(job, None));
            }
            self.plan("install/", plans);
            page
        });
        let mut reply = result(reply);
        reply["id"] = json!(id);
        self.out.send("schelf.detail", &reply);
    }

    pub fn show_product(&self, id: &str) {
        let page = catalog::detail(id);
        let packages = match &page {
            Ok((_, Some(Job::InstallSystemPackages { packages }))) => packages.clone(),
            _ => Vec::new(),
        };
        self.send_page(id, page);
        self.prepare(&packages);
        self.refresh_profile();
    }

    /// Has system packages someone looks at downloaded, so installing them starts right away.
    fn prepare(&self, packages: &[String]) {
        let installed =
            |app: &InstalledApp| app.source == Source::System && packages.contains(&app.id);
        if !self.preview && !packages.is_empty() && !self.state().apps.iter().any(installed) {
            let _ = block_on(system_packages::prepare(packages));
        }
    }

    pub fn follow_channel(&self, id: &str, name: &str) {
        self.send_page(
            id,
            channel::follow(id, name).and_then(|()| catalog::detail(id)),
        );
        self.refresh_profile();
    }

    pub fn change_options(&self, arg: &Value) {
        let mut apps = self.state().apps.clone();
        let reply = options::request(&mut apps, arg, self.preview);
        if let Some(changed) = apps
            .into_iter()
            .find(|app| text(arg, "key").strip_prefix("services/") == Some(&app.key))
            && let Some(app) = self
                .state()
                .apps
                .iter_mut()
                .find(|app| app.key == changed.key)
        {
            app.services = changed.services;
        }
        self.out.send("schelf.options", &reply);
    }

    pub fn change_preferences(&self, arg: &Value) {
        let (apps, policy) = {
            let state = self.state();
            (state.apps.clone(), state.policy.clone())
        };
        self.out.send(
            "schelf.preferences",
            &preferences::handle(&apps, arg, self.preview, &policy),
        );
    }

    /// Reads the file this window was opened for, and returns the plan and app to look up when
    /// a store might have it too.
    pub fn inspect_parcel(&self) -> Option<(String, String)> {
        let file = self.installer.as_ref()?;
        let parcel = Parcel::inspect(Path::new(&file.path));
        let mut state = self.state();
        state.parcels.remove(PARCEL);
        if let Some(previous) = state.listing.take() {
            state.jobs.remove(&previous);
        }
        let mut wanted = None;
        let reply = parcel.map(|parcel| {
            let mut file = parcel.details().clone();
            if let Some(id) = parcel.listing_id() {
                state.pages += 1;
                let plan = format!("{PARCEL}/{}", state.pages);
                file["listingKey"] = json!(plan);
                state.listing = Some(plan.clone());
                wanted = Some((plan, id.to_owned()));
            }
            state.parcels.insert(PARCEL.to_owned(), parcel);
            file
        });
        self.out.send("schelf.parcel", &result(reply));
        self.publish(&state);
        wanted
    }

    pub fn offer_listing(&self, key: String, id: &str) {
        let Some((mut page, job)) = catalog::alternative(id) else {
            return;
        };
        let mut state = self.state();
        if state.listing.as_ref() == Some(&key) {
            page["plan"] = json!(key);
            state.jobs.insert(key, Plan::new(job, None));
            self.publish(&state);
            self.out.send("schelf.alternative", &page);
        }
    }

    pub fn run_program(&self, arg: &Value) {
        let id = text(arg, "key");
        let response = self
            .state()
            .parcels
            .get(id)
            .ok_or_else(missing)
            .and_then(|parcel| parcel.run(arg["token"].as_str()));
        let mut reply = result(response);
        reply["key"] = json!(id);
        self.out.send("schelf.program", &reply);
    }

    pub fn list_sources(&self) {
        let (reply, plans) = sources::list();
        self.plan("source/", plans);
        self.out.send("schelf.sources", &reply);
    }

    pub fn launch(&self, arg: &Value) {
        let key = text(arg, "key");
        let state = self.state();
        let Some(app) = state.apps.iter().find(|app| app.key == key) else {
            return;
        };
        let Some(desktop) = app.desktop.clone() else {
            return;
        };
        let (out, source, name) = (self.out.clone(), app.source, app.name.clone());
        let token = arg["token"].as_str().map(str::to_owned);
        luft_dbus::runtime::spawn(async move {
            let mut reply = result(
                schelf_lib::open(Opening {
                    desktop,
                    source,
                    token,
                })
                .await,
            );
            reply["name"] = json!(name);
            out.send("schelf.opened", &reply);
        });
    }

    pub fn offer_updates(&self, mut reply: Value, plans: Jobs) {
        self.plan("update/", plans);
        let mut state = self.state();
        state.revision += 1;
        reply["revision"] = json!(state.revision);
        self.out.send("schelf.updates", &reply);
    }

    pub fn update(&self, arg: &Value) {
        let state = self.state();
        if arg["revision"] != state.revision {
            return;
        }
        let keys: Vec<&str> = arg["keys"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .filter(|key| key.starts_with("update/"))
            .collect();
        let plans: Vec<Plan> = keys
            .iter()
            .filter_map(|key| state.jobs.get(*key))
            .filter(|plan| plan.job.allowed_by(&state.policy))
            .cloned()
            .collect();
        let Some(command) = keys.first().filter(|_| !plans.is_empty()) else {
            return;
        };
        let title = text(arg, "title");
        if let Err(error) =
            operations::enqueue_updates(self.client(), &plans, &state.jobs, command, title)
        {
            self.out.send(
                "schelf.updateError",
                &json!({"revision":state.revision, "error":error}),
            );
        }
    }

    fn client(&self) -> &Client {
        self.client.as_ref().expect("active operation queue")
    }

    pub fn run(&self, arg: &Value) {
        let state = self.state();
        let id = text(arg, "key");
        let plan = match state.parcels.get(id) {
            Some(parcel) => parcel.approved(),
            None => state.jobs.get(id).cloned().ok_or_else(missing),
        };
        let accepted = plan.and_then(|plan| {
            operations::enqueue(self.client(), plan, &state.jobs, id, text(arg, "title"))
        });
        self.out.send("schelf.accepted", &result(accepted));
    }
}
