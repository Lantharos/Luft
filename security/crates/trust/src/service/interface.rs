use std::sync::{Arc, Mutex as SyncMutex};
use std::time::{Duration, Instant};

use luft_dbus::idle::Idle;
use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use tokio::sync::Mutex;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use super::desktop;
use super::error::Error;
use super::properties::{self, Dict};
use super::shown::Shown;
use super::status::{self, Status};
use crate::boot::{other_systems, started, startup};
use crate::disk;
use crate::disk::layout;
use crate::disk::unlock::keys;
use crate::keys::{mok, others};
use crate::system::secrets::secret::Secret;

const CHECK: &str = "com.lantharos.trust.check";
const ENCRYPTION: &str = "com.lantharos.trust.manage-encryption";
const OWN_HOME: &str = "com.lantharos.trust.manage-own-home";
const SECURE_BOOT: &str = "com.lantharos.trust.manage-secure-boot";
const CONFIRM_STARTUP: &str = "com.lantharos.trust.confirm-startup";
const OTHER_SYSTEMS: &str = "com.lantharos.trust.remove-other-systems";
const FRESH: Duration = Duration::from_secs(2);

pub struct Trust {
    idle: Arc<Idle>,
    busy: Arc<Mutex<()>>,
    snapshot: SyncMutex<Option<(Instant, Arc<Status>)>>,
}

impl Trust {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self {
            idle,
            busy: Arc::default(),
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

    pub(super) fn forget_status(&self) {
        *self.snapshot.lock().expect("status lock") = None;
    }

    async fn run<T: Send + 'static>(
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
        properties::disk(self.status().await.disk.as_ref())
    }

    async fn generate_recovery_key(&self) -> Result<Shown, Error> {
        Ok(Shown(keys::generate_recovery_key()?))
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
            disk::login::people::manage::change(
                uid,
                &operation,
                &user,
                &authorization,
                &phrase,
                &password,
            )
        })
        .await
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
    ) -> Result<(), Error> {
        polkit::authorize(connection, &header, CONFIRM_STARTUP).await?;
        let _activity = self.idle.hold();
        Ok(tokio::task::spawn_blocking(started::confirm)
            .await
            .map_err(|_| Error::Failed("The startup couldn't be confirmed.".to_owned()))??)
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
}
