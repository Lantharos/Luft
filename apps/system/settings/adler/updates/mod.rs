mod firmware;
use crate::Sender;
use luft_dbus::runtime::{self, block_on};
use luft_software::{
    system::image::{self, Deployments, Update, UpdatePolicy},
    task::{Cancel, Task},
};
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::{UpdateCheck, UpdateOffer};
use std::sync::{Arc, Mutex};

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
enum Action {
    Status,
    Check,
    Download,
    Rollback,
    Restart,
    Schedule { policy: UpdatePolicy },
    Firmware { id: String, version: String },
    Cancel,
}

#[derive(Default)]
struct State {
    offer: Option<Update>,
    active: Option<Cancel>,
}

#[derive(Clone, Default)]
pub struct Updates(Arc<Mutex<State>>);

impl Updates {
    pub fn overview(&self, out: &Sender) {
        let updates = self.clone();
        let out = out.clone();
        runtime::handle().spawn_blocking(move || updates.refresh(&out));
    }

    pub fn load(&self, out: &Sender) {
        self.start(out, Action::Status);
    }

    pub fn request(&self, out: &Sender, json: &str) {
        if let Ok(action) = serde_json::from_str(json)
            && !super::system::preview()
        {
            self.start(out, action);
        }
    }

    fn start(&self, out: &Sender, action: Action) {
        let mut state = self.0.lock().unwrap();
        if let Some(cancel) = &state.active {
            if matches!(action, Action::Cancel) {
                cancel.cancel();
            }
            return;
        }
        let label = match action {
            Action::Status => "status",
            Action::Check => "check",
            Action::Download if state.offer.is_none() => return,
            Action::Download => "download",
            Action::Rollback => "rollback",
            Action::Restart => "restart",
            Action::Schedule { .. } => "schedule",
            Action::Firmware { .. } => "firmware",
            Action::Cancel => return,
        };
        let cancel = Cancel::default();
        state.active = Some(cancel.clone());
        let this = self.clone();
        let out = out.clone();
        out.send("updates.busy", label);
        out.send("updates.progress", &Value::Null);
        out.send("updates.problem", &Value::Null);
        runtime::handle().spawn_blocking(move || {
            let task = Task {
                cancel: &cancel,
                report: &|progress| out.send("updates.progress", &progress),
            };
            let mut result = this.run(action, task);
            this.refresh(&out);
            if label == "status"
                && !super::system::preview()
                && block_on(image::downloading()).unwrap_or(false)
            {
                out.send("updates.busy", "download");
                let size = this.0.lock().unwrap().offer.as_ref().map(|item| item.size);
                result = block_on(image::follow(size, task));
                this.refresh(&out);
            }
            if let Err(error) = result
                && !cancel.is_cancelled()
            {
                out.send("updates.problem", &error);
            }
            if matches!(label, "status" | "check" | "firmware") && !super::system::preview() {
                out.send("updates.firmware", &block_on(firmware::list()).ok());
            }
            let mut state = this.0.lock().unwrap();
            state.active = None;
            out.send("updates.busy", &Value::Null);
        });
    }

    fn refresh(&self, out: &Sender) {
        let Ok(deployments) = block_on(Deployments::load()) else {
            out.send("updates.system", &Value::Null);
            return;
        };
        let policy = block_on(image::policy()).ok();
        let mut state = self.0.lock().unwrap();
        let checked = UpdateCheck::load().at;
        state.offer = UpdateOffer::load()
            .update
            .filter(|update| deployments.lacks(update));
        let available = state.offer.as_ref().map(|item| {
            json!({
                "version":item.release.version,
                "notes":item.release.notes,
                "size":item.size
            })
        });
        let data = json!({
            "status":deployments.status(),
            "available":available,
            "checked":checked,
            "apps":luft_software::apps::updates::waiting().ok(),
            "policy":policy,
            "channel":deployments.channel_choice()
        });
        out.send("updates.system", &data);
    }

    fn run(&self, action: Action, task: Task) -> Result<(), String> {
        match action {
            Action::Status | Action::Cancel => Ok(()),
            Action::Check => {
                let update = block_on(Deployments::load())?.check()?;
                UpdateOffer { update }.save()?;
                UpdateCheck::now()?;
                Ok(())
            }
            Action::Download => {
                let size = self.0.lock().unwrap().offer.as_ref().map(|item| item.size);
                block_on(image::download(size, task))
            }
            Action::Schedule { policy } => block_on(image::set_policy(policy)),
            Action::Restart => block_on(luft_dbus::power::restart()),
            Action::Rollback => block_on(image::rollback()),
            Action::Firmware { id, version } => firmware::install(&id, &version, task),
        }
    }
}
