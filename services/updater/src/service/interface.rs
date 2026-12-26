use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use luft_dbus::idle::Idle;
use luft_dbus_macros::introspect;
use luft_policy::Policy;
use luft_variant::{Channel, Variant};
use zbus::message::Header;
use zbus::object_server::{ObjectServer, SignalEmitter};
use zbus::{Connection, interface};

use super::PATH;
use super::download::{follow, forget_found, note_found, update_system_packages};
use super::error::Error;
use crate::bootc::{self, Fetch, Next, Process};
use crate::schedule::{self, Every, Schedule};

const DOWNLOAD: &str = "com.lantharos.updater.download";
const ROLLBACK: &str = "com.lantharos.updater.rollback";
const SCHEDULE: &str = "com.lantharos.updater.schedule";
const VARIANT: &str = "com.lantharos.updater.variant";
const CHANNEL: &str = "com.lantharos.updater.channel";
const PUBLISHED_FOR: Duration = Duration::from_secs(10 * 60);

pub struct Updater {
    idle: Arc<Idle>,
    pub(super) downloading: Mutex<Option<Process>>,
    pub(super) downloaded: AtomicU64,
    pub(super) building: AtomicBool,
    schedule: Mutex<Schedule>,
    stable: Mutex<Option<(Instant, bool)>>,
}

/// What a download does to the system, which decides what follows once it's done.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Change {
    Update,
    Variant,
    Move,
    Retarget,
}

impl Change {
    pub fn stages(self) -> bool {
        self != Self::Retarget
    }

    pub fn moves(self) -> bool {
        matches!(self, Self::Move | Self::Retarget)
    }
}

impl Updater {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self {
            idle,
            downloading: Mutex::new(None),
            downloaded: AtomicU64::new(0),
            building: AtomicBool::new(false),
            schedule: Mutex::new(Schedule::load()),
            stable: Mutex::new(None),
        }
    }

    fn fetching(&self) -> Option<Process> {
        self.downloading.lock().expect("download lock").clone()
    }

    fn planned(&self) -> Schedule {
        *self.schedule.lock().expect("schedule lock")
    }

    fn effective(&self) -> Schedule {
        self.planned().under(&Policy::load().updates)
    }

    /// The channel the system moves to: the one the policy names while the system follows
    /// another, or else the one chosen while it had nothing new enough.
    async fn waiting(&self) -> Result<Option<Channel>, Error> {
        let Some(required) = Policy::load().updates.channel else {
            return Ok(self.planned().waiting);
        };
        let followed = self.blocking(bootc::followed_channel).await?;
        Ok((followed != Some(required)).then_some(required))
    }

    /// What to do next: follow the image the policy names, or else the channel the system
    /// waits for or follows.
    async fn next(&self) -> Result<Next, Error> {
        if let Some(image) = Policy::load().updates.image {
            return self.blocking(move || bootc::next_image(&image)).await;
        }
        let waiting = self.waiting().await?;
        self.blocking(move || bootc::next(waiting)).await
    }

    async fn plan(&self, planned: Schedule) -> Result<(), Error> {
        self.blocking(move || planned.save()).await?;
        *self.schedule.lock().expect("schedule lock") = planned;
        Ok(())
    }

    pub(super) async fn checked(&self, emitter: &SignalEmitter<'_>) -> Result<(), Error> {
        self.plan(Schedule {
            checked: schedule::now(),
            ..self.planned()
        })
        .await?;
        let _ = self.last_checked_changed(emitter).await;
        Ok(())
    }

    async fn wait_for(&self, waiting: Option<Channel>) -> Result<(), Error> {
        self.plan(Schedule {
            waiting,
            ..self.planned()
        })
        .await
    }

    /// Stops waiting once the system follows the channel it waited for. A move can leave an
    /// update from the old channel staged, which keeps the system waiting after the restart.
    pub(super) async fn arrive(&self) {
        let Some(waiting) = self.planned().waiting else {
            return;
        };
        if let Ok(Some(followed)) = self.blocking(bootc::followed_channel).await
            && followed == waiting
        {
            let _ = self.wait_for(None).await;
        }
    }

    async fn fetch_next(
        &self,
        next: Next,
        scheduled: bool,
        server: &ObjectServer,
        emitter: &SignalEmitter<'_>,
    ) -> Result<bool, Error> {
        let (target, change) = match next {
            Next::Nothing => return Ok(false),
            Next::Update => (None, Change::Update),
            Next::Move(target) => (Some(target), Change::Move),
            Next::Retarget(target) => (Some(target), Change::Retarget),
        };
        let fetch = || match &target {
            Some(target) => Fetch::switch(target),
            None => Fetch::upgrade(),
        };
        self.begin(fetch, scheduled, change, server, emitter)
            .await?;
        Ok(true)
    }

    async fn authorize(
        &self,
        connection: &Connection,
        header: &Header<'_>,
        action: &str,
    ) -> Result<(), Error> {
        if luft_dbus::polkit::is_authorized(connection, header, action).await? {
            Ok(())
        } else {
            Err(Error::not_authorized())
        }
    }

    async fn begin(
        &self,
        fetch: impl FnOnce() -> anyhow::Result<Fetch>,
        scheduled: bool,
        change: Change,
        server: &ObjectServer,
        emitter: &SignalEmitter<'_>,
    ) -> Result<(), Error> {
        let fetch = {
            let mut downloading = self.downloading.lock().expect("download lock");
            if downloading.is_some() {
                return Err(Error::Busy(
                    "An update is already being downloaded.".to_owned(),
                ));
            }
            let fetch = fetch()?;
            *downloading = Some(fetch.process());
            fetch
        };
        self.downloaded.store(0, Ordering::Relaxed);
        let _ = self.downloaded_changed(emitter).await;
        let _ = self.downloading_changed(emitter).await;
        let updater = server.interface::<_, Updater>(PATH).await?;
        tokio::spawn(follow(updater, fetch, scheduled, change, self.idle.clone()));
        Ok(())
    }

    fn refuse_while_downloading(&self) -> Result<(), Error> {
        if self.fetching().is_some_and(|bootc| bootc.running()) {
            return Err(Error::Busy("An update is being downloaded.".to_owned()));
        }
        Ok(())
    }

    async fn blocking<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T, Error> {
        let _activity = self.idle.hold();
        tokio::task::spawn_blocking(work)
            .await
            .map_err(|_| Error::Failed("The updater stopped unexpectedly.".to_owned()))?
            .map_err(Error::from)
    }
}

#[introspect]
#[interface(name = "com.lantharos.Updater1")]
impl Updater {
    #[zbus(property)]
    fn downloading(&self) -> bool {
        self.fetching().is_some()
    }

    #[zbus(property)]
    fn downloaded(&self) -> u64 {
        self.downloaded.load(Ordering::Relaxed)
    }

    /// Whether the download is in and the system packages are being built for it, which can't
    /// be stopped.
    #[zbus(property)]
    fn building(&self) -> bool {
        self.building.load(Ordering::Relaxed)
    }

    #[zbus(property)]
    fn schedule(&self) -> &'static str {
        self.effective().every.name()
    }

    #[zbus(property)]
    fn download_automatically(&self) -> bool {
        self.effective().download
    }

    #[zbus(property)]
    fn last_checked(&self) -> u64 {
        self.planned().checked
    }

    #[zbus(signal)]
    pub(super) async fn finished(emitter: &SignalEmitter<'_>, error: &str) -> zbus::Result<()>;

    #[zbus(signal)]
    pub(super) async fn update_found(emitter: &SignalEmitter<'_>, ready: bool) -> zbus::Result<()>;

    async fn set_schedule(
        &self,
        schedule: &str,
        download: bool,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, SCHEDULE).await?;
        let every = Every::named(schedule)?;
        let requested = Schedule {
            every,
            download,
            ..self.planned()
        };
        if requested.under(&Policy::load().updates) != requested {
            return Err(Error::managed());
        }
        self.plan(Schedule {
            every,
            download,
            ..self.planned()
        })
        .await?;
        let _ = self.schedule_changed(&emitter).await;
        let _ = self.download_automatically_changed(&emitter).await;
        Ok(())
    }

    async fn run_schedule(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(object_server)] server: &ObjectServer,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            return Err(Error::not_authorized());
        }
        let planned = self.effective();
        if !planned.due(schedule::now()) || self.fetching().is_some() {
            return Ok(());
        }
        if luft_dbus::network::metered(connection).await {
            eprintln!("Not checking for updates over a metered connection.");
            return Ok(());
        }
        let Ok(next) = self.next().await else {
            return Ok(());
        };
        let available = !matches!(next, Next::Nothing);
        if matches!(next, Next::Retarget(_)) || (available && planned.download) {
            self.fetch_next(next, true, server, &emitter).await?;
            return Ok(());
        }
        self.checked(&emitter).await?;
        tokio::spawn(update_system_packages(
            connection.clone(),
            self.idle.clone(),
        ));
        if available {
            note_found();
            Updater::update_found(&emitter, false).await?;
        } else {
            forget_found();
        }
        Ok(())
    }

    async fn status(&self) -> Result<String, Error> {
        let waiting = self.waiting().await?;
        self.blocking(move || bootc::status(waiting)).await
    }

    /// JSON: the running version of Luft, and the bytes on the drive that it, a downloaded update
    /// and the older versions kept on the computer hold.
    async fn space(&self) -> Result<String, Error> {
        self.blocking(|| Ok(serde_json::to_string(&crate::space::measure()?)?))
            .await
    }

    /// "yes" or "no" for whether a stable version is out, or "unknown" when the registry
    /// couldn't be asked. An answer is kept for a few minutes.
    async fn stable_released(&self) -> Result<&'static str, Error> {
        let kept = *self.stable.lock().expect("stable lock");
        let known = match kept.filter(|(asked, _)| asked.elapsed() < PUBLISHED_FOR) {
            Some((_, published)) => Some(published),
            None => {
                let published = self
                    .blocking(|| Ok(bootc::published(Channel::Stable)))
                    .await?;
                if let Some(published) = published {
                    *self.stable.lock().expect("stable lock") = Some((Instant::now(), published));
                }
                published
            }
        };
        Ok(match known {
            Some(true) => "yes",
            Some(false) => "no",
            None => "unknown",
        })
    }

    async fn download(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(object_server)] server: &ObjectServer,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, DOWNLOAD).await?;
        if Policy::load().updates.image.is_none() && self.waiting().await?.is_none() {
            return self
                .begin(Fetch::upgrade, false, Change::Update, server, &emitter)
                .await;
        }
        let next = self.next().await?;
        if !self.fetch_next(next, false, server, &emitter).await? {
            return Err(Error::Failed(
                "There's no update to download yet.".to_owned(),
            ));
        }
        Ok(())
    }

    /// Has updates come from `channel` from now on. Returns whether the move started right away,
    /// which it does when the channel has a version at least as new as the running one;
    /// otherwise the system moves once the channel catches up, taking nightlies meanwhile when
    /// it waits for stable.
    async fn switch_channel(
        &self,
        channel: &str,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(object_server)] server: &ObjectServer,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<bool, Error> {
        self.authorize(connection, &header, CHANNEL).await?;
        self.refuse_while_downloading()?;
        let channel = Channel::named(channel)
            .ok_or_else(|| Error::Failed(format!("“{channel}” isn't one of Luft's channels.")))?;
        let policy = Policy::load().updates;
        if policy.image.is_some() || policy.channel.is_some_and(|required| required != channel) {
            return Err(Error::managed());
        }
        if self.blocking(bootc::followed_channel).await? == Some(channel) {
            self.wait_for(None).await?;
            return Ok(false);
        }
        self.wait_for(Some(channel)).await?;
        match self.blocking(move || bootc::next(Some(channel))).await? {
            next @ (Next::Move(_) | Next::Retarget(_)) => {
                self.fetch_next(next, false, server, &emitter).await
            }
            Next::Update | Next::Nothing => Ok(false),
        }
    }

    async fn switch_variant(
        &self,
        variant: &str,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(object_server)] server: &ObjectServer,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, VARIANT).await?;
        self.refuse_while_downloading()?;
        let named = Variant::named(variant);
        if named.name() != variant {
            return Err(Error::Failed(format!(
                "“{variant}” isn't one of Luft's images."
            )));
        }
        let target = self.blocking(move || bootc::switch_target(named)).await?;
        self.begin(
            || Fetch::switch(&target),
            false,
            Change::Variant,
            server,
            &emitter,
        )
        .await
    }

    async fn cancel(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, DOWNLOAD).await?;
        if let Some(bootc) = self.fetching() {
            bootc.stop();
        }
        Ok(())
    }

    async fn apply(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, DOWNLOAD).await?;
        self.refuse_while_downloading()?;
        self.blocking(bootc::apply).await
    }

    async fn rollback(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.authorize(connection, &header, ROLLBACK).await?;
        self.refuse_while_downloading()?;
        self.blocking(bootc::rollback).await
    }
}
