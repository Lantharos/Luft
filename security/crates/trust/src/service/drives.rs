use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex as SyncMutex};

use luft_dbus::idle::Idle;
use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use tokio::sync::{Mutex, Notify};
use zbus::OwnedFd;
use zbus::message::Header;
use zbus::object_server::InterfaceRef;
use zbus::{Connection, interface};
use zbus::{OwnedVariant, Variant};

use super::PATH;
use super::changes::Allowed;
use super::error::Error;
use super::shown::Shown;
use super::typed::typed;
use crate::drives::reencrypt::Progress;
use crate::drives::{self, Change, DriveStatus, Record};
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

const CHANGE: &str = "com.lantharos.trust.change-drives";
const CHECK: &str = "com.lantharos.trust.check";
const MANAGE: &str = "com.lantharos.trust.manage-drive-encryption";
const RECOVERY_KEY: &str = "com.lantharos.trust.show-recovery-key";
const UNLOCK: &str = "com.lantharos.trust.unlock-drive";

type Dict = HashMap<String, OwnedVariant>;

struct Worker {
    stop: Arc<AtomicBool>,
    wake: Arc<Notify>,
    progress: Option<Progress>,
    again: bool,
}

#[derive(Clone, Default)]
struct Workers(Arc<SyncMutex<HashMap<String, Worker>>>);

impl Workers {
    fn claim(&self, uuid: &str) -> Option<(Arc<AtomicBool>, Arc<Notify>)> {
        let mut workers = self.0.lock().expect("workers lock");
        if let Some(worker) = workers.get_mut(uuid) {
            worker.again = worker.stop.load(Ordering::Relaxed);
            return None;
        }
        let stop = Arc::new(AtomicBool::new(false));
        let wake = Arc::new(Notify::new());
        workers.insert(
            uuid.to_owned(),
            Worker {
                stop: stop.clone(),
                wake: wake.clone(),
                progress: None,
                again: false,
            },
        );
        Some((stop, wake))
    }

    fn report(&self, uuid: &str, progress: Progress) {
        if let Some(worker) = self.0.lock().expect("workers lock").get_mut(uuid) {
            worker.progress = Some(progress);
        }
    }

    /// Lets go of a drive, and tells whether someone resumed it while its worker was stopping.
    fn release(&self, uuid: &str) -> bool {
        let worker = self.0.lock().expect("workers lock").remove(uuid);
        worker.is_some_and(|worker| worker.again)
    }

    fn stop(&self, uuid: &str) {
        if let Some(worker) = self.0.lock().expect("workers lock").get_mut(uuid) {
            worker.again = false;
            worker.stop.store(true, Ordering::Relaxed);
            worker.wake.notify_waiters();
        }
    }

    fn running(&self, uuid: &str) -> Option<Option<Progress>> {
        self.0
            .lock()
            .expect("workers lock")
            .get(uuid)
            .map(|worker| worker.progress)
    }
}

pub struct Drives {
    idle: Arc<Idle>,
    busy: Arc<Mutex<()>>,
    workers: Workers,
    allowed: Allowed,
}

fn state(drive: &DriveStatus, running: bool) -> &'static str {
    match (drive.change, running, drive.paused) {
        (None, _, _) if drive.decrypted => "off",
        (None, _, _) => "on",
        (Some(Change::Encrypt), true, _) => "encrypting",
        (Some(Change::Decrypt), true, _) => "decrypting",
        (Some(_), false, true) => "paused",
        (Some(_), false, false) => "waiting",
    }
}

fn entry(drive: &DriveStatus, running: Option<Option<Progress>>) -> Dict {
    let live = running.flatten();
    let values: [(&str, Variant<'_>); 7] = [
        ("Device", drive.device.as_str().into()),
        ("State", state(drive, running.is_some()).into()),
        (
            "Change",
            drive
                .change
                .map_or("", |change| {
                    if change == Change::Encrypt {
                        "encrypt"
                    } else {
                        "decrypt"
                    }
                })
                .into(),
        ),
        (
            "Progress",
            live.map_or(drive.progress, |live| live.done).into(),
        ),
        (
            "Remaining",
            live.map_or(0, |live| live.remaining_seconds).into(),
        ),
        ("AutoUnlock", drive.auto_unlock.into()),
        ("RecoveryKeyStored", drive.recovery_key_stored.into()),
    ];
    values
        .into_iter()
        .filter_map(|(key, value)| Some((key.to_owned(), value.try_to_owned().ok()?)))
        .collect()
}

impl Drives {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self {
            idle,
            busy: Arc::default(),
            workers: Workers::default(),
            allowed: Allowed::nobody(),
        }
    }

    async fn run<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T, Error> {
        let _activity = self.idle.hold();
        let Ok(_busy) = self.busy.clone().try_lock_owned() else {
            return Err(Error::busy());
        };
        let result = tokio::task::spawn_blocking(work)
            .await
            .map_err(|_| Error::Failed("The change stopped unexpectedly.".to_owned()))?;
        Ok(result?)
    }
}

fn drive_id(id: &str) -> Result<(), Error> {
    if uuid::is_uuid(id) {
        Ok(())
    } else {
        Err(Error::Unsupported(
            "That isn't a drive Luft encrypts.".to_owned(),
        ))
    }
}

fn ready() -> Vec<Record> {
    if let Err(error) = drives::restore() {
        eprintln!("Couldn't get back to the drives this computer looks after: {error:#}");
    }
    drives::ready()
}

pub async fn continue_work(connection: &Connection) -> zbus::Result<()> {
    let drives: InterfaceRef<Drives> = connection.object_server().interface(PATH).await?;
    for record in tokio::task::spawn_blocking(ready).await.unwrap_or_default() {
        start_worker(drives.clone(), record);
    }
    announce(&drives).await;
    Ok(())
}

async fn announce(drives: &InterfaceRef<Drives>) {
    let _ = drives
        .get()
        .await
        .drives_changed(drives.signal_emitter())
        .await;
}

async fn follow_battery(
    connection: Connection,
    on_battery: Arc<AtomicBool>,
    plugged_in: Arc<Notify>,
) {
    luft_dbus::power::watch_on_battery(&connection, on_battery, plugged_in).await;
}

async fn wait_for_power(on_battery: &AtomicBool, plugged_in: &Notify, stop: &AtomicBool) {
    loop {
        let notified = plugged_in.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        if !on_battery.load(Ordering::Relaxed) || stop.load(Ordering::Relaxed) {
            return;
        }
        notified.await;
    }
}

fn start_worker(drives: InterfaceRef<Drives>, record: Record) {
    tokio::spawn(async move {
        let (idle, workers) = {
            let inner = drives.get().await;
            (inner.idle.clone(), inner.workers.clone())
        };
        let uuid = record.uuid.clone();
        let Some((stop, wake)) = workers.claim(&uuid) else {
            return;
        };
        let _activity = idle.hold();
        let on_battery = Arc::new(AtomicBool::default());
        let battery = tokio::spawn(follow_battery(
            drives.signal_emitter().connection().clone(),
            on_battery.clone(),
            wake.clone(),
        ));
        let (sender, mut receiver) = tokio::sync::watch::channel(Progress::default());
        let forward = {
            let (drives, workers, uuid) = (drives.clone(), workers.clone(), uuid.clone());
            tokio::spawn(async move {
                while receiver.changed().await.is_ok() {
                    workers.report(&uuid, *receiver.borrow());
                    announce(&drives).await;
                }
            })
        };
        announce(&drives).await;
        let mut next = Some(record);
        while let Some(mut record) = next.take() {
            let (sender, flag, unplugged) = (sender.clone(), stop.clone(), on_battery.clone());
            let finished = tokio::task::spawn_blocking(move || {
                drives::work::run(&mut record, &flag, &unplugged, &mut |update| {
                    let _ = sender.send(update);
                })
                .map(|done| (done, record))
            })
            .await;
            match finished {
                Ok(Ok((false, record)))
                    if !stop.load(Ordering::Relaxed) && on_battery.load(Ordering::Relaxed) =>
                {
                    wait_for_power(&on_battery, &wake, &stop).await;
                    if !stop.load(Ordering::Relaxed) {
                        next = Some(record);
                    }
                }
                Ok(Err(error)) => {
                    eprintln!("Changing the encryption of drive {uuid} paused: {error:#}")
                }
                _ => {}
            }
        }
        battery.abort();
        drop(sender);
        let _ = forward.await;
        if workers.release(&uuid) {
            let waiting = tokio::task::spawn_blocking(drives::ready).await;
            let resumed = waiting.unwrap_or_default().into_iter();
            for record in resumed.filter(|record| record.uuid == uuid) {
                start_worker(drives.clone(), record);
            }
        }
        announce(&drives).await;
    });
}

#[introspect]
#[interface(name = "com.lantharos.Trust1.Drives")]
impl Drives {
    #[zbus(property)]
    async fn drives(&self) -> HashMap<String, Dict> {
        let statuses = tokio::task::spawn_blocking(drives::status)
            .await
            .unwrap_or_default();
        statuses
            .iter()
            .map(|drive| {
                (
                    drive.uuid.clone(),
                    entry(drive, self.workers.running(&drive.uuid)),
                )
            })
            .collect()
    }

    /// Lets the caller's process change drives through UDisks without being asked again, until the
    /// connection it called this on closes.
    async fn allow_changes(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, CHANGE).await?;
        let caller = header.sender().ok_or_else(Error::not_authorized)?;
        self.allowed
            .while_connected(connection, caller.to_owned(), self.idle.clone())
            .await
    }

    /// Makes what an unlocked drive holds `size` bytes, or as big as its partition for none. The
    /// key this computer keeps is used when `passphrase` is empty.
    async fn resize(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        size: u64,
        passphrase: OwnedFd,
    ) -> Result<(), Error> {
        let caller = header.sender().ok_or_else(Error::not_authorized)?;
        if !self.allowed.includes(connection, caller).await {
            polkit::authorize(connection, &header, CHANGE).await?;
        }
        let passphrase = typed(passphrase).await?;
        self.run(move || drives::size::resize(&device, size, &passphrase))
            .await
    }

    async fn check(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
    ) -> Result<(String, Vec<(String, bool, String)>, String), Error> {
        polkit::authorize(connection, &header, CHECK).await?;
        let _activity = self.idle.hold();
        let on_battery = luft_dbus::power::on_battery(connection).await;
        let assessment = tokio::task::spawn_blocking(move || drives::check(&device, on_battery))
            .await
            .map_err(|_| Error::Failed("The checks stopped unexpectedly.".to_owned()))??;
        Ok((
            assessment.method.to_owned(),
            assessment
                .checks
                .into_iter()
                .map(|check| (check.id.to_owned(), check.passed, check.message))
                .collect(),
            assessment.auto_unlock,
        ))
    }

    async fn encrypt(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        recovery_key: String,
        passphrase: String,
        auto_unlock: bool,
    ) -> Result<String, Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let (recovery_key, passphrase) = (Secret::from(recovery_key), Secret::from(passphrase));
        let on_battery = luft_dbus::power::on_battery(connection).await;
        let record = self
            .run(move || {
                drives::encrypt(&device, &recovery_key, &passphrase, auto_unlock, on_battery)
            })
            .await?;
        let uuid = record.uuid.clone();
        start_worker(connection.object_server().interface(PATH).await?, record);
        Ok(uuid)
    }

    async fn decrypt(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        unlock: String,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let unlock = Secret::from(unlock);
        let on_battery = luft_dbus::power::on_battery(connection).await;
        let record = self
            .run(move || drives::decrypt(&device, &unlock, on_battery))
            .await?;
        start_worker(connection.object_server().interface(PATH).await?, record);
        Ok(())
    }

    async fn set_up_unlocking(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        unlock: String,
        recovery_key: String,
        auto_unlock: bool,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let (unlock, recovery_key) = (Secret::from(unlock), Secret::from(recovery_key));
        self.run(move || drives::set_up_unlocking(&device, &unlock, &recovery_key, auto_unlock))
            .await?;
        announce(&connection.object_server().interface(PATH).await?).await;
        Ok(())
    }

    async fn pause(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uuid: String,
    ) -> Result<(), Error> {
        drive_id(&uuid)?;
        polkit::authorize(connection, &header, MANAGE).await?;
        let paused = uuid.clone();
        self.run(move || drives::pause(&paused)).await?;
        self.workers.stop(&uuid);
        announce(&connection.object_server().interface(PATH).await?).await;
        Ok(())
    }

    async fn resume(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uuid: String,
        unlock: String,
    ) -> Result<(), Error> {
        drive_id(&uuid)?;
        polkit::authorize(connection, &header, MANAGE).await?;
        let unlock = Secret::from(unlock);
        let record = self.run(move || drives::resume(&uuid, &unlock)).await?;
        start_worker(connection.object_server().interface(PATH).await?, record);
        Ok(())
    }

    async fn unlock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uuid: String,
    ) -> Result<(), Error> {
        drive_id(&uuid)?;
        polkit::authorize(connection, &header, UNLOCK).await?;
        self.run(move || drives::unlock(&uuid)).await
    }

    async fn unlock_with_passphrase(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        passphrase: OwnedFd,
    ) -> Result<String, Error> {
        polkit::authorize(connection, &header, UNLOCK).await?;
        let passphrase = typed(passphrase).await?;
        let opened = self
            .run(move || drives::passphrase::unlock(&device, &passphrase))
            .await?;
        Ok(opened.display().to_string())
    }

    async fn change_passphrase(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        device: String,
        current: OwnedFd,
        new: OwnedFd,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MANAGE).await?;
        let (current, new) = (typed(current).await?, typed(new).await?);
        self.run(move || drives::passphrase::change(&device, &current, &new))
            .await
    }

    async fn show_recovery_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        uuid: String,
    ) -> Result<Shown, Error> {
        drive_id(&uuid)?;
        polkit::authorize(connection, &header, RECOVERY_KEY).await?;
        let _activity = self.idle.hold();
        let key = tokio::task::spawn_blocking(move || drives::recovery_key(&uuid))
            .await
            .map_err(|_| Error::Failed("The recovery key couldn't be read.".to_owned()))??;
        Ok(Shown(key))
    }

    async fn r#continue(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            return Err(Error::not_authorized());
        }
        let _activity = self.idle.hold();
        Ok(continue_work(connection).await?)
    }
}
