use std::sync::{Arc, Mutex as SyncMutex};
use std::time::{Duration, Instant};

use luft_dbus::idle::Idle;
use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use tokio::sync::Mutex;
use zbus::message::Header;
use zbus::object_server::{ObjectServer, SignalEmitter};
use zbus::{Connection, interface};

use super::PATH;
use super::actions;
use super::desktop;
use super::error::Error;
use super::properties::{self, Dict};
use super::shown::Shown;
use super::status::{self, Status};
use super::system_disk::{self, Encryption, Resizing};
use crate::boot::{other_systems, started, startup};
use crate::disk;
use crate::disk::layout::{self, old_system};
use crate::disk::moving;
use crate::disk::unlock::keys;
use crate::keys::{mok, others};
use crate::system::secrets::secret::Secret;
use luft_disks::moving::layout::Span;

const CHECK: &str = "com.lantharos.trust.check";
const ENCRYPTION: &str = "com.lantharos.trust.manage-encryption";
const OWN_HOME: &str = "com.lantharos.trust.manage-own-home";
const RECOVERY_KEY: &str = "com.lantharos.trust.show-recovery-key";
const SECURE_BOOT: &str = "com.lantharos.trust.manage-secure-boot";
const CONFIRM_STARTUP: &str = "com.lantharos.trust.confirm-startup";
const OTHER_SYSTEMS: &str = "com.lantharos.trust.remove-other-systems";
const ACCEPT_SECURE_BOOT: &str = "com.lantharos.trust.accept-secure-boot-change";
const RESIZE_SYSTEM: &str = "com.lantharos.trust.resize-system";
const MOVE_SYSTEM: &str = "com.lantharos.trust.move-system";
const FRESH: Duration = Duration::from_secs(2);

pub struct Trust {
    pub(super) idle: Arc<Idle>,
    pub(super) encryption: Encryption,
    pub(super) resizing: Resizing,
    busy: Arc<Mutex<()>>,
    measuring: Mutex<()>,
    snapshot: SyncMutex<Option<(Instant, Arc<Status>)>>,
}

impl Trust {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self {
            idle,
            encryption: Encryption::default(),
            resizing: Resizing::default(),
            busy: Arc::default(),
            measuring: Mutex::default(),
            snapshot: SyncMutex::default(),
        }
    }

    async fn status(&self) -> Arc<Status> {
        if let Some((taken, status)) = self.snapshot.lock().expect("status lock").as_ref()
            && taken.elapsed() < FRESH
        {
            return status.clone();
        }
        let status = Arc::new(
            tokio::task::spawn_blocking(status::gather)
                .await
                .expect("gathering status doesn't panic"),
        );
        *self.snapshot.lock().expect("status lock") = Some((Instant::now(), status.clone()));
        status
    }

    async fn latest_status(&self) -> Arc<Status> {
        let latest = self
            .snapshot
            .lock()
            .expect("status lock")
            .as_ref()
            .map(|(_, status)| status.clone());
        match latest {
            Some(status) => status,
            None => self.status().await,
        }
    }

    pub(super) fn forget_status(&self) {
        *self.snapshot.lock().expect("status lock") = None;
    }

    pub(super) async fn run<T: Send + 'static>(
        &self,
        emitter: &SignalEmitter<'_>,
        work: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T, Error> {
        let _activity = self.idle.hold();
        let Ok(_busy) = self.busy.clone().try_lock_owned() else {
            return Err(Error::busy());
        };
        let result = tokio::task::spawn_blocking(work)
            .await
            .map_err(|_| Error::Failed("The change stopped unexpectedly.".to_owned()))?;
        self.forget_status();
        self.announce(emitter).await;
        Ok(result?)
    }

    async fn announce(&self, emitter: &SignalEmitter<'_>) {
        let _ = self.secure_boot_changed(emitter).await;
        let _ = self.tpm_changed(emitter).await;
        let _ = self.signing_key_changed(emitter).await;
        let _ = self.startup_changed(emitter).await;
        let _ = self.disk_changed(emitter).await;
        let _ = self.anti_cheat_changed(emitter).await;
    }
}

type OtherStartup = (String, String, String, Vec<(u16, String)>, Vec<String>);

#[introspect]
#[interface(name = "com.lantharos.Trust1")]
impl Trust {
    #[zbus(property)]
    async fn secure_boot(&self) -> String {
        self.status().await.secure_boot.name().to_owned()
    }

    #[zbus(property)]
    async fn tpm(&self) -> Dict {
        properties::tpm(&self.status().await.tpm)
    }

    #[zbus(property)]
    async fn signing_key(&self) -> Dict {
        properties::signing_key(&self.status().await.signing_key)
    }

    #[zbus(property)]
    async fn startup(&self) -> Dict {
        properties::startup(&self.status().await.startup)
    }

    #[zbus(property)]
    async fn anti_cheat(&self) -> Dict {
        properties::anti_cheat(&self.status().await.anti_cheat)
    }

    #[zbus(property)]
    async fn disk(&self) -> Dict {
        let running = self.encryption.running();
        let resizing = self.resizing.latest();
        let status = if running.is_some() || resizing.is_some() {
            self.latest_status().await
        } else {
            self.status().await
        };
        properties::disk(status.disk.as_ref(), running, resizing.as_ref())
    }

    async fn generate_recovery_key(&self) -> Result<Shown, Error> {
        let key = match disk::unclaimed::owner_key() {
            Some(key) => key,
            None => keys::generate_recovery_key()?,
        };
        Ok(Shown(key))
    }

    async fn manage_private_home(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        operation: String,
        user: String,
        credentials: (String, String, String),
    ) -> Result<(), Error> {
        let action = match operation.as_str() {
            "create" | "remove" | "replace" | "fingerprint" | "forget-fingerprint" => OWN_HOME,
            "add" | "reset" | "retire" | "delete" | "erase" | "restore" | "request" | "enable"
            | "reseal" => ENCRYPTION,
            _ => return Err(Error::Failed("Unknown account action.".to_owned())),
        };
        polkit::authorize(connection, &header, action).await?;
        let (authorization, phrase, password) = (
            Secret::from(credentials.0),
            Secret::from(credentials.1),
            Secret::from(credentials.2),
        );
        let uid = luft_identity::caller::uid(connection, &header)
            .await?
            .ok_or_else(Error::not_authorized)?;
        self.run(&emitter, move || {
            disk::login::manage::change(uid, &operation, &user, &authorization, &phrase, &password)
        })
        .await
    }

    async fn encrypt_system_disk(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        recovery_key: String,
        passphrase: String,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, ENCRYPTION).await?;
        let (recovery_key, passphrase) = (Secret::from(recovery_key), Secret::from(passphrase));
        let on_battery = luft_dbus::power::on_battery(connection).await;
        self.run(&emitter, move || {
            disk::encrypting::request(&recovery_key, &passphrase, on_battery)
        })
        .await
    }

    async fn claim_system_disk(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        #[zbus(object_server)] server: &ObjectServer,
        recovery_key: String,
        passphrase: String,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            return Err(Error::not_authorized());
        }
        let (recovery_key, passphrase) = (Secret::from(recovery_key), Secret::from(passphrase));
        self.run(&emitter, move || {
            disk::unclaimed::claim(&recovery_key, &passphrase)
        })
        .await?;
        system_disk::start(server.interface(PATH).await?);
        Ok(())
    }

    async fn cancel_system_disk_encryption(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, ENCRYPTION).await?;
        if luft_policy::Policy::load().encryption.needs_encryption() {
            return Err(Error::managed());
        }
        self.run(&emitter, disk::encrypting::cancel).await
    }

    async fn set_up_tpm_unlock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        unlock: String,
        pin: String,
    ) -> Result<Shown, Error> {
        polkit::authorize(connection, &header, ENCRYPTION).await?;
        let (unlock, pin) = (Secret::from(unlock), Secret::from(pin));
        let created = self
            .run(&emitter, move || actions::set_up_tpm_unlock(&unlock, &pin))
            .await?;
        Ok(Shown(created.unwrap_or_default()))
    }

    async fn remove_tpm_unlock(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        unlock: String,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, ENCRYPTION).await?;
        let unlock = Secret::from(unlock);
        self.run(&emitter, move || actions::remove_tpm_unlock(&unlock))
            .await
    }

    async fn accept_secure_boot_change(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, ACCEPT_SECURE_BOOT).await?;
        self.run(&emitter, disk::unlock::seal::accept_secure_boot_change)
            .await
    }

    async fn show_recovery_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<Shown, Error> {
        polkit::authorize(connection, &header, RECOVERY_KEY).await?;
        let _activity = self.idle.hold();
        let key = tokio::task::spawn_blocking(actions::show_recovery_key)
            .await
            .map_err(|_| Error::Failed("The recovery key couldn't be read.".to_owned()))??;
        Ok(Shown(key))
    }

    async fn check_recovery_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        recovery_key: String,
    ) -> Result<bool, Error> {
        polkit::authorize(connection, &header, CHECK).await?;
        let _activity = self.idle.hold();
        let Ok(_busy) = self.busy.clone().try_lock_owned() else {
            return Err(Error::busy());
        };
        let typed = Secret::from(recovery_key);
        Ok(
            tokio::task::spawn_blocking(move || actions::recovery_key_works(&typed))
                .await
                .map_err(|_| Error::Failed("The recovery key couldn't be checked.".to_owned()))??,
        )
    }

    async fn replace_recovery_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        unlock: String,
    ) -> Result<Shown, Error> {
        polkit::authorize(connection, &header, ENCRYPTION).await?;
        let unlock = Secret::from(unlock);
        let key = self
            .run(&emitter, move || actions::replace_recovery_key(&unlock))
            .await?;
        Ok(Shown(key))
    }

    async fn enroll_signing_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<String, Error> {
        polkit::authorize(connection, &header, SECURE_BOOT).await?;
        self.run(&emitter, mok::request).await
    }

    async fn cancel_signing_key_enrollment(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, SECURE_BOOT).await?;
        self.run(&emitter, mok::cancel).await
    }

    async fn remove_other_keys(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<String, Error> {
        polkit::authorize(connection, &header, SECURE_BOOT).await?;
        self.run(&emitter, others::request_removal).await
    }

    async fn keep_other_keys(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, SECURE_BOOT).await?;
        self.run(&emitter, others::withdraw_removal).await
    }

    async fn install_signed_startup(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, SECURE_BOOT).await?;
        self.run(&emitter, || startup::install(None)).await
    }

    async fn confirm_startup(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, CONFIRM_STARTUP).await?;
        let _activity = self.idle.hold();
        let moved = tokio::task::spawn_blocking(|| {
            started::confirm()?;
            anyhow::Ok(moving::confirmed())
        })
        .await
        .map_err(|_| Error::Failed("The startup couldn't be confirmed.".to_owned()))??;
        match moved {
            Ok(true) => {
                self.forget_status();
                self.announce(&emitter).await;
            }
            Ok(false) => {}
            Err(error) => eprintln!("Luft couldn't settle on the drive it moved to: {error:#}"),
        }
        Ok(())
    }

    async fn desktop_held(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        desktop::held(connection, &header).await
    }

    async fn desktop_failed(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        desktop::failed(connection, &header).await
    }

    async fn other_startups(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<Vec<OtherStartup>, Error> {
        polkit::authorize(connection, &header, CHECK).await?;
        let _activity = self.idle.hold();
        let startups = tokio::task::spawn_blocking(other_systems::list)
            .await
            .map_err(|_| Error::Failed("Other systems couldn't be looked at.".to_owned()))??;
        Ok(startups
            .into_iter()
            .map(|startup| {
                (
                    startup.esp,
                    startup.folder,
                    startup.kind.name().to_owned(),
                    startup.entries,
                    startup.partitions,
                )
            })
            .collect())
    }

    async fn remove_startups(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        folders: Vec<(String, String)>,
        partitions: Vec<String>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, OTHER_SYSTEMS).await?;
        let folders: Vec<(String, String)> = folders
            .into_iter()
            .map(|(esp, folder)| (esp.to_lowercase(), folder))
            .collect();
        let partitions: Vec<String> = partitions.iter().map(|uuid| uuid.to_lowercase()).collect();
        self.run(&emitter, move || {
            other_systems::remove(&folders, &partitions)
        })
        .await
    }

    async fn old_system_size(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<u64, Error> {
        polkit::authorize(connection, &header, CHECK).await?;
        let _activity = self.idle.hold();
        let _measuring = self.measuring.lock().await;
        Ok(tokio::task::spawn_blocking(old_system::size)
            .await
            .map_err(|_| Error::Failed("The old system couldn't be measured.".to_owned()))??)
    }

    async fn remove_old_system(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, OTHER_SYSTEMS).await?;
        self.run(&emitter, old_system::remove).await
    }

    async fn grow_system(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        unlock: String,
    ) -> Result<u64, Error> {
        polkit::authorize(connection, &header, OTHER_SYSTEMS).await?;
        let unlock = Secret::from(unlock);
        self.run(&emitter, move || layout::grow(&unlock)).await
    }

    async fn grow_system_at_start(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, RESIZE_SYSTEM).await?;
        self.run(&emitter, layout::grow_at_start).await
    }

    async fn cancel_system_resize(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, RESIZE_SYSTEM).await?;
        self.run(&emitter, layout::cancel_waiting).await
    }

    async fn resize_system(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        size: u64,
        unlock: String,
    ) -> Result<u64, Error> {
        polkit::authorize(connection, &header, RESIZE_SYSTEM).await?;
        let unlock = Secret::from(unlock);
        self.run(&emitter, move || layout::resize(size, &unlock))
            .await
    }

    async fn move_system(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        drive: String,
        offset: u64,
        size: u64,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MOVE_SYSTEM).await?;
        self.run(&emitter, move || {
            moving::request(&drive, moving::Place::Free(Span { offset, size }))
        })
        .await
    }

    async fn erase_and_move_system(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
        drive: String,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MOVE_SYSTEM).await?;
        self.run(&emitter, move || {
            moving::request(&drive, moving::Place::Erase)
        })
        .await
    }

    async fn cancel_system_move(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, MOVE_SYSTEM).await?;
        self.run(&emitter, moving::cancel).await
    }

    async fn forget_system_move_failure(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, CHECK).await?;
        self.run(&emitter, || {
            moving::forget_failure();
            Ok(())
        })
        .await
    }

    async fn remove_earlier_copy(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, OTHER_SYSTEMS).await?;
        self.run(&emitter, moving::remove_earlier).await
    }
}
