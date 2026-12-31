mod firmware;
mod options;
use crate::Sender;
use futures_util::StreamExt;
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
use std::pin::pin;
use std::sync::{Arc, Mutex};

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
enum Action {
    /// A download someone or something else started.
    #[serde(skip)]
    Follow,
    Check,
    Download,
    Rollback,
    Channel {
        channel: Channel,
        waiting: bool,
    },
    Switch {
        variant: Variant,
    },
    Restart,
    Schedule {
        policy: UpdatePolicy,
    },
    Firmware {
        id: String,
        version: String,
    },
    Cancel,
}

#[derive(Default)]
struct State {
    offer: Option<Update>,
    active: Option<Cancel>,
    stoppable: bool,
    watching: bool,
    options: options::Options,
}

fn check() -> Result<(), String> {
    let update = block_on(Deployments::load())?.check()?;
    UpdateOffer { update }.save()?;
    UpdateCheck::now().map(drop)
}

/// Whether the computer looked for updates on schedule after Settings last did.
fn checked_since() -> bool {
    let scheduled = block_on(image::policy())
        .ok()
        .and_then(|policy| policy.checked);
    scheduled > UpdateCheck::load().at
}

#[derive(Clone, Default)]
pub struct Updates(Arc<Mutex<State>>);

impl Updates {
    pub fn load(&self, out: &Sender, page: &str) {
        let updates = self.clone();
        let out = out.clone();
        let options = page == "updates";
        let firmware = page != "home";
        runtime::handle().spawn_blocking(move || {
            updates.refresh(&out, options);
            if super::system::preview() {
                return;
            }
            updates.watch(&out);
            if firmware {
                out.send("updates.firmware", &block_on(firmware::list()).ok());
            }
            if checked_since() && check().is_ok() {
                updates.refresh(&out, false);
            }
        });
    }

    /// Follows downloads that start on schedule or from elsewhere, for as long as Settings is open.
    fn watch(&self, out: &Sender) {
        if std::mem::replace(&mut self.0.lock().unwrap().watching, true) {
            return;
        }
        let updates = self.clone();
        let out = out.clone();
        runtime::spawn(async move {
            let changes = image::changes().await;
            updates.follow(&out).await;
            let Ok(changes) = changes else {
                return;
            };
            let mut changes = pin!(changes);
            while changes.next().await.is_some() {
                updates.follow(&out).await;
            }
        });
    }

    async fn follow(&self, out: &Sender) {
        if self.0.lock().unwrap().active.is_none() && image::downloading().await.unwrap_or(false) {
            self.start(out, Action::Follow);
        }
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
            Action::Check => "check",
            Action::Download if state.offer.is_none() => return,
            Action::Download | Action::Follow => "download",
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
            let result = this.run(action, task);
            this.refresh(
                &out,
                matches!(label, "check" | "channel" | "switch" | "rollback"),
            );
            if let Err(error) = result
                && !cancel.is_cancelled()
            {
                out.send("updates.problem", &error);
            }
            if matches!(label, "check" | "firmware") {
                out.send("updates.firmware", &block_on(firmware::list()).ok());
            }
            this.0.lock().unwrap().active = None;
            out.send("updates.busy", &Value::Null);
            if label != "download" {
                block_on(this.follow(&out));
            }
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
            "channel":deployments.channel_choice()
        });
        self.0.lock().unwrap().offer = offer;
        out.send("updates.system", &data);
        if options {
            self.options(out, deployments, channel_managed, hide_graphics);
        }
    }

    fn offered_size(&self) -> Option<u64> {
        self.0.lock().unwrap().offer.as_ref().map(|item| item.size)
    }

    fn run(&self, action: Action, task: Task) -> Result<(), String> {
        match action {
            Action::Cancel => Ok(()),
            Action::Check => check(),
            Action::Download => block_on(image::download(self.offered_size(), task)),
            Action::Follow => block_on(image::follow(self.offered_size(), task)),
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
