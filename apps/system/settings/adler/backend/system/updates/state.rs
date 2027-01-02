use std::cell::{Cell, RefCell};
use std::sync::Arc;

use adler::{App, Topic, Type};
use luft_policy::Policy;
use luft_software::apps::updates::waiting;
use luft_software::system::image::{
    self, ChannelChoice, Deployments, Release, Status, Update, UpdatePolicy,
};
use luft_software::variant::Variant;
use serde::Serialize;
use settings_lib::{UpdateCheck, UpdateOffer};
use tokio::sync::Notify;
use tokio::task::JoinHandle;

use super::firmware;
use super::options;
use super::work::Active;

/// The version of the system and the one it could be updated to, unless it can’t be updated.
pub static SYSTEM: Topic<Option<SystemUpdates>> = Topic::new("system-updates");
/// The updates for the computer’s own parts.
pub static FIRMWARE: Topic<Option<Vec<firmware::FirmwareUpdate>>> = Topic::new("firmware");

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SystemUpdates {
    status: Status,
    available: Option<AvailableUpdate>,
    /// When the computer last looked for updates.
    checked: Option<u64>,
    /// How many apps have updates.
    apps: Option<usize>,
    policy: Option<UpdatePolicy>,
    channel: Option<ChannelChoice>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct AvailableUpdate {
    #[serde(flatten)]
    release: Release,
    size: u64,
    /// Secure Boot has to be given Luft’s new key first.
    needs_key: bool,
}

pub struct Updates {
    pub(super) app: App,
    offer: RefCell<Option<Update>>,
    pub(super) active: RefCell<Option<Arc<Active>>>,
    /// Work ended, so something else may have started.
    pub(super) finished: Notify,
    pub(super) following: Cell<bool>,
    options: RefCell<Option<JoinHandle<()>>>,
    pub(super) switch: Cell<Option<(Variant, u64)>>,
}

/// Looks for an update of the system.
pub async fn look() -> Result<(), String> {
    let deployments = Deployments::load().await?;
    adler::blocking(move || {
        let update = deployments.check()?;
        UpdateOffer { update }.save()?;
        UpdateCheck::now().map(drop)
    })
    .await
}

impl Updates {
    pub fn new(app: App) -> Self {
        Self {
            app,
            offer: RefCell::default(),
            active: RefCell::default(),
            finished: Notify::new(),
            following: Cell::default(),
            options: RefCell::default(),
            switch: Cell::default(),
        }
    }

    /// Whether the computer looked for updates on schedule after Settings last did.
    pub async fn looked_on_schedule(&self) -> bool {
        let scheduled = image::policy().await.ok().and_then(|policy| policy.checked);
        scheduled > UpdateCheck::load().at
    }

    pub fn offered_size(&self) -> Option<u64> {
        self.offer.borrow().as_ref().map(|update| update.size)
    }

    /// How much there is to download for other graphics drivers, once that’s known.
    pub fn switch_size(&self, variant: Variant) -> Option<u64> {
        self.switch
            .get()
            .filter(|(to, _)| *to == variant)
            .map(|(_, size)| size)
    }

    pub async fn refresh(&self, options: bool) {
        let (deployments, policy) = tokio::join!(Deployments::load(), image::policy());
        let Ok(deployments) = deployments else {
            return self.app.send(&SYSTEM, &None);
        };
        let (overview, offer, deployments) = adler::blocking(move || {
            let offer = UpdateOffer::load()
                .update
                .filter(|update| deployments.lacks(update));
            let overview = SystemUpdates {
                status: deployments.status(),
                available: offer.as_ref().map(|update| AvailableUpdate {
                    release: update.release.clone(),
                    size: update.size,
                    needs_key: update.needs_key(),
                }),
                checked: UpdateCheck::load().at,
                apps: waiting().ok(),
                policy: policy.ok(),
                channel: deployments.channel_choice(),
            };
            (overview, offer, deployments)
        })
        .await;
        self.offer.replace(offer);
        self.app.send(&SYSTEM, &Some(overview));
        if options {
            let looking = options::look(self.app.clone(), deployments, Policy::load().updates);
            if let Some(before) = self.options.replace(Some(adler::spawn(looking))) {
                before.abort();
            }
        }
    }

    pub async fn find_firmware(&self) {
        self.app.send(&FIRMWARE, &firmware::list().await.ok());
    }
}
