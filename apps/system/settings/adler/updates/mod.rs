mod firmware;
mod options;
use crate::Sender;
use luft_dbus::runtime::{self, block_on};
use luft_software::{
    progress::Stage,
    system::image::{self, Deployments, StableRelease, Update, UpdatePolicy},
    task::{Cancel, Task},
    variant::{Channel, Variant},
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
    Channel { channel: Channel, waiting: bool },
    Switch { variant: Variant },
    Restart,
    Schedule { policy: UpdatePolicy },
    Firmware { id: String, version: String },
    Cancel,
}

#[derive(Default)]
struct State {
    offer: Option<Update>,
    active: Option<Cancel>,
    stoppable: bool,
    options: options::Options,
}

#[derive(Clone, Default)]
pub struct Updates(Arc<Mutex<State>>);

impl Updates {
    pub fn overview(&self, out: &Sender, system: bool) {
        let updates = self.clone();
        let out = out.clone();
        runtime::handle().spawn_blocking(move || {
            updates.refresh(&out, false);
            if system && !super::system::preview() {
                out.send("updates.firmware", &block_on(firmware::list()).ok());
            }
        });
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
            if matches!(action, Action::Cancel) && state.stoppable {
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
            Action::Channel { channel, .. } => {
                out.send("updates.target", &channel);
                "channel"
            }
            Action::Switch { variant } => {
                out.send("updates.target", &variant);
                "switch"
            }
            Action::Restart => "restart",
            Action::Schedule { .. } => "schedule",
            Action::Firmware { .. } => "firmware",
            Action::Cancel => return,
        };
        let cancel = Cancel::default();
        state.active = Some(cancel.clone());
        state.stoppable = matches!(label, "download" | "switch" | "channel");
        let this = self.clone();
        let out = out.clone();
        out.send("updates.busy", label);
        out.send("updates.progress", &Value::Null);
        out.send("updates.problem", &Value::Null);
        runtime::handle().spawn_blocking(move || {
            let task = Task {
                cancel: &cancel,
                report: &|progress| {
                    if progress.stage == Stage::Installing {
                        this.0.lock().unwrap().stoppable = false;
                    }
                    out.send("updates.progress", &progress);
                },
            };
            let mut result = this.run(action, task);
            this.refresh(
                &out,
                matches!(
                    label,
                    "status" | "check" | "channel" | "switch" | "rollback"
                ),
            );
            if label == "status"
                && !super::system::preview()
                && block_on(image::downloading()).unwrap_or(false)
            {
                this.0.lock().unwrap().stoppable = true;
                out.send("updates.busy", "download");
                let size = this.0.lock().unwrap().offer.as_ref().map(|item| item.size);
                result = block_on(image::follow(size, task));
                this.refresh(&out, true);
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

    fn refresh(&self, out: &Sender, options: bool) {
        let Ok(deployments) = block_on(Deployments::load()) else {
            out.send("updates.system", &Value::Null);
            return;
        };
        let policy = block_on(image::policy()).ok();
        let rules = luft_policy::Policy::load().updates;
        let channel_managed = rules.channel.is_some() || rules.image.is_some();
        let checked = UpdateCheck::load().at;
        let offer = UpdateOffer::load()
            .update
            .filter(|update| deployments.lacks(update));
        let available = offer.as_ref().map(|item| {
            json!({
                "version":item.release.version,
                "notes":item.release.notes,
                "released":item.release.released,
                "size":item.size,
                "needsKey":item.needs_key()
            })
        });
        let status = deployments.status();
        let hide_graphics =
            rules.image.is_some() || status.returning.is_some() || status.switching.is_some();
        let data = json!({
            "status":status,
            "available":available,
            "checked":checked,
            "apps":luft_software::apps::updates::waiting().ok(),
            "policy":policy,
            "channel":deployments.channel_choice(),
            "managed": {
                "schedule": rules.schedule.is_some(),
                "download": rules.download.is_some(),
                "channel": channel_managed
            }
        });
        self.0.lock().unwrap().offer = offer;
        out.send("updates.system", &data);
        if options {
            self.options(out, deployments, channel_managed, hide_graphics);
        }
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
            Action::Channel { channel, waiting } => {
                let rules = luft_policy::Policy::load().updates;
                if rules.channel.is_some() || rules.image.is_some() {
                    return Ok(());
                }
                let choice = block_on(Deployments::load())?.channel_choice();
                if choice.is_none_or(|choice| choice.waiting != waiting || choice.chosen == channel)
                {
                    return Ok(());
                }
                if !waiting
                    && channel == Channel::Stable
                    && block_on(image::stable_release()) != StableRelease::Released
                {
                    return Ok(());
                }
                block_on(image::switch_channel(channel, task))?;
                UpdateOffer::default().save()
            }
            Action::Switch { variant } => {
                let deployments = block_on(Deployments::load())?;
                let status = deployments.status();
                if luft_policy::Policy::load().updates.image.is_some()
                    || deployments.variant_offer() != Some(variant)
                    || status.returning.is_some()
                    || status.switching.is_some()
                {
                    return Ok(());
                }
                let size = self
                    .0
                    .lock()
                    .unwrap()
                    .options
                    .size
                    .filter(|&(to, _)| to == variant)
                    .map(|(_, size)| size);
                block_on(image::switch(variant, size, task))?;
                UpdateOffer::default().save()
            }
            Action::Schedule { policy } => block_on(image::set_policy(policy)),
            Action::Restart => block_on(luft_dbus::power::restart()),
            Action::Rollback => block_on(image::rollback()),
            Action::Firmware { id, version } => firmware::install(&id, &version, task),
        }
    }
}
