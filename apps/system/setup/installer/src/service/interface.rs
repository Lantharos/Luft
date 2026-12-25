use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use anyhow::Context;
use luft_dbus::idle::Idle;
use luft_dbus_macros::introspect;
use luft_i18n::t;
use luft_installer_contract::{InstallPlan, Regional};
use luft_meet::Handoff;
use luft_meet::sealed::Code;
use luft_policy::{Erasing, Policy};
use luft_trust::TRUST;
use luft_variant::ReleaseFacts;
use tokio::sync::watch;
use zbus::message::Header;
use zbus::object_server::{InterfaceRef, ObjectServer, SignalEmitter};
use zbus::{Connection, OwnedObjectPath, interface};
use zeroize::Zeroizing;

use super::PATH;
use super::error::Error;
use super::language;
use super::setup::{self, Enrollment};
use crate::L10N;
use crate::config::Config;
use crate::first_boot::fingerprint::Enrolling;
use crate::install::configure::regional;
use crate::install::drive::encryption::Protection;
use crate::install::drive::plan;
use crate::install::windows::Windows;
use crate::install::{self, Account, Answers, Destination, Job, Stage, Status};
use crate::options::Options;
use crate::phase::Phase;
use crate::system::accounts::uid_of;
use crate::unclaimed::{self, erase};
use crate::{first_boot, meet, phase, survey};

mod first_start;
mod installing;
mod ownership;

const INSTALL: &str = "com.lantharos.installer.install";
const FINISH: &str = "com.lantharos.installer.finish-first-boot";
const SET_UP: &str = "com.lantharos.installer.set-up";
const ERASE: &str = "com.lantharos.installer.erase";
const LEAVING: Duration = Duration::from_secs(1);
const FIREWALL: &str = "com.lantharos.Firewall1";
const FIREWALL_PATH: &str = "/com/lantharos/Firewall1";
const SIGN_IN: &str = "com.lantharos.SignIn1";
const SIGN_IN_PATH: &str = "/com/lantharos/SignIn1";

pub struct Installer {
    options: Arc<Options>,
    config: Arc<Config>,
    release: ReleaseFacts,
    idle: Arc<Idle>,
    status: Arc<Mutex<Status>>,
    answers: Arc<Answers>,
    started: Arc<AtomicBool>,
    /// Whether an install since setup started erased what the computer started before.
    erased: Arc<AtomicBool>,
    meet: Option<Handoff>,
    box_code: Arc<Mutex<Option<Zeroizing<String>>>>,
    enrollment: tokio::sync::Mutex<Option<Enrollment>>,
}

impl Installer {
    pub fn new(options: Options, config: Config, meet: Option<Handoff>, idle: Arc<Idle>) -> Self {
        Self {
            meet,
            options: Arc::new(options),
            config: Arc::new(config),
            release: ReleaseFacts::of_this_system(),
            idle,
            status: Arc::new(Mutex::new(Status::idle())),
            answers: Arc::default(),
            started: Arc::default(),
            erased: Arc::default(),
            box_code: Arc::default(),
            enrollment: tokio::sync::Mutex::default(),
        }
    }

    fn current(&self) -> Status {
        self.status.lock().expect("status lock").clone()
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

    async fn setup_app_user(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<String, Error> {
        self.authorize(connection, header, SET_UP).await?;
        setup::setup_app_user(connection, header, &self.options.state_dir, uid_of).await
    }

    /// Does what ends the caller's own session once the caller has its answer.
    fn soon(&self, work: fn()) {
        let idle = self.idle.clone();
        tokio::spawn(async move {
            let _activity = idle.hold();
            tokio::time::sleep(LEAVING).await;
            work();
        });
    }

    fn scratch(&self) -> PathBuf {
        self.options.target.with_extension("unclaimed")
    }

    async fn blocking<T: Send + 'static>(
        work: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T, Error> {
        tokio::task::spawn_blocking(work)
            .await
            .map_err(|_| Error::Failed(t!(L10N, "installer-stopped")))?
            .map_err(Error::from)
    }
}

fn parsed(regional: &str) -> Result<Regional, Error> {
    let regional: Regional = serde_json::from_str(regional).map_err(|error| {
        Error::Failed(t!(
            L10N,
            "installer-settings-invalid",
            error = error.to_string()
        ))
    })?;
    regional::check(&regional)?;
    Ok(regional)
}

async fn forward(installer: InterfaceRef<Installer>, mut updates: watch::Receiver<Status>) {
    while updates.changed().await.is_ok() {
        let status = updates.borrow_and_update().clone();
        let inner = installer.get().await;
        let previous = std::mem::replace(
            &mut *inner.status.lock().expect("status lock"),
            status.clone(),
        );
        let emitter = installer.signal_emitter();
        if status.stage == Stage::Failed {
            let _ = inner.erased_changed(emitter).await;
        }
        if previous.stage != status.stage {
            let _ = inner.stage_changed(emitter).await;
        }
        if previous.error != status.error {
            let _ = inner.error_changed(emitter).await;
        }
        if previous.secure_boot_code != status.secure_boot_code {
            let _ = inner.secure_boot_code_changed(emitter).await;
        }
        let _ = inner.progress_changed(emitter).await;
    }
}

#[introspect]
#[interface(name = "com.lantharos.Installer1")]
impl Installer {
    #[zbus(property)]
    fn phase(&self) -> String {
        phase::detect(&self.options.state_dir).name().to_owned()
    }

    #[zbus(property)]
    fn stage(&self) -> String {
        self.current().stage.name().to_owned()
    }

    #[zbus(property)]
    fn progress(&self) -> f64 {
        self.current().progress
    }

    #[zbus(property)]
    fn error(&self) -> String {
        self.current().error
    }

    #[zbus(property)]
    fn secure_boot_code(&self) -> String {
        self.current().secure_boot_code
    }

    #[zbus(property)]
    fn erased(&self) -> bool {
        self.erased.load(Ordering::Relaxed)
    }

    #[zbus(property)]
    fn version(&self) -> String {
        self.config.version.clone()
    }

    #[zbus(property)]
    fn early(&self) -> bool {
        self.release.early
    }

    #[zbus(property)]
    fn stable_released(&self) -> bool {
        self.release.stable_released
    }

    async fn survey(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        self.take_survey(connection, &header).await
    }

    async fn install(
        &self,
        request: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(object_server)] server: &ObjectServer,
    ) -> Result<(), Error> {
        self.start_install(request, connection, &header, server)
            .await
    }

    /// Opens the moving box Meet Luft packed with the code it showed, and
    /// keeps the code so the install unpacks the box into the new account.
    async fn open_moving_box(
        &self,
        code: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        self.unpack_code(code, connection, &header).await
    }

    async fn configure(
        &self,
        regional: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.take_settings(regional, connection, &header).await
    }

    async fn create_account(
        &self,
        name: String,
        full_name: String,
        password: String,
        recovery_key: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.take_account(name, full_name, password, recovery_key, connection, &header)
            .await
    }

    async fn finish_first_boot(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.end_first_boot(connection, &header).await
    }

    /// Ends the part of whoever installed Luft for someone else, once Luft's
    /// key is in place: from the next start on, the computer waits for its owner.
    async fn leave_to_owner(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.hand_over(connection, &header).await
    }

    /// Makes the computer its owner's: the account and regional settings given
    /// here, and the disk's keys in place of the temporary one. The owner's
    /// session then starts in place of setup's.
    #[allow(clippy::too_many_arguments)]
    async fn claim(
        &self,
        regional: String,
        name: String,
        full_name: String,
        password: String,
        recovery_key: String,
        passphrase: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.make_owned(
            regional,
            name,
            full_name,
            password,
            recovery_key,
            passphrase,
            connection,
            &header,
        )
        .await
    }

    /// Erases every account, file and app at the next start, which this
    /// begins, and leaves Luft waiting for a new owner.
    async fn erase(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.erase_for_new_owner(connection, &header).await
    }

    /// Says whether a network the computer is on is a home or a public one,
    /// for the person setting it up, whom the firewall would otherwise ask
    /// for the password they just chose.
    async fn set_network_type(
        &self,
        network: OwnedObjectPath,
        kind: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.keep_network_type(network, kind, connection, &header)
            .await
    }

    async fn enroll_signing_key(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        self.add_signing_key(connection, &header).await
    }

    async fn enroll_fingerprint(
        &self,
        finger: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        self.add_fingerprint(finger, connection, &header, emitter)
            .await
    }

    /// Adds a security key for the account being set up, whom the sign-in
    /// service would otherwise ask for the password they just chose.
    async fn enroll_security_key(
        &self,
        pin: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        self.add_security_key(pin, connection, &header).await
    }

    async fn stop_fingerprint(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        self.end_fingerprint(connection, &header).await
    }

    async fn use_language(
        &self,
        language: &str,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        match phase::detect(&self.options.state_dir) {
            Phase::Live => self.authorize(connection, &header, INSTALL).await?,
            Phase::Handover | Phase::Unclaimed | Phase::FirstBoot | Phase::Installed => {
                self.setup_app_user(connection, &header).await?;
            }
        }
        language::choose(language);
        Ok(())
    }

    #[zbus(signal)]
    pub async fn fingerprint_status(
        emitter: &SignalEmitter<'_>,
        result: &str,
        done: bool,
    ) -> zbus::Result<()>;
}
