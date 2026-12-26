use std::collections::BTreeMap;
use std::fs::File;
use std::os::fd::AsFd;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use luft_dbus::idle::Idle;
use luft_dbus_macros::introspect;
use luft_policy::Policy;
use tokio::sync::{Semaphore, mpsc};
use zbus::OwnedFd;
use zbus::fdo::DBusProxy;
use zbus::message::Header;
use zbus::names::BusName;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use super::error::Error;
use super::unreviewed::approver;
use crate::changes::{self, Afterwards, Escalate, NotApproved, Report, Step};
use crate::extensions::unreviewed::Unreviewed;
use crate::extensions::{self, Signed};

const CHANGE: &str = "com.lantharos.packages.change";
const TOOLS: &str = "com.lantharos.packages.tools";
const SOURCES: &str = "com.lantharos.packages.sources";
const LONGEST_CAPABILITY: usize = 256;
const EXTENSIONS: &str = "com.lantharos.packages.extensions";

pub(super) fn allowed(by: impl FnOnce(&Policy) -> bool) -> Result<(), Error> {
    if by(&Policy::load()) {
        Ok(())
    } else {
        Err(Error::managed())
    }
}

fn stopped() -> Error {
    Error::Failed("The system packages service stopped unexpectedly.".to_owned())
}

enum Event {
    Step(Step),
    Escalate(std::sync::mpsc::Sender<bool>),
}

/// The caller of a change that only needed an administrator if it turned out not to be plain.
type Approver<'a> = Option<(&'a Connection, &'a Header<'a>)>;

pub struct Packages {
    idle: Arc<Idle>,
    busy: AtomicBool,
    describe_slots: Arc<Semaphore>,
}

impl Packages {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self {
            idle,
            busy: AtomicBool::new(false),
            describe_slots: Arc::new(Semaphore::new(4)),
        }
    }

    async fn refuse_sandboxed(connection: &Connection, header: &Header<'_>) -> Result<(), Error> {
        let Some(sender) = header.sender() else {
            return Err(Error::not_authorized());
        };
        let credentials = DBusProxy::new(connection)
            .await?
            .get_connection_credentials(BusName::Unique(sender.to_owned()))
            .await?;
        let Some(pidfd) = credentials.process_fd() else {
            return Err(Error::not_authorized());
        };
        if luft_identity::caller::sandboxed(pidfd.as_fd()) != luft_identity::caller::Caller::You {
            return Err(Error::not_authorized());
        }
        Ok(())
    }

    async fn authorize(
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

    /// The account an extension call is for, once polkit allowed it.
    async fn extension_caller(connection: &Connection, header: &Header<'_>) -> Result<u32, Error> {
        Self::authorize(connection, header, EXTENSIONS).await?;
        luft_identity::caller::uid(connection, header)
            .await?
            .ok_or_else(Error::not_authorized)
    }

    /// Runs `work`, which changes the system packages, reporting its steps, and once the caller
    /// has its answer, what's left of it. With `approver`, the work asks it for
    /// com.lantharos.packages.change once it finds the change isn't plain.
    async fn change(
        &self,
        emitter: &SignalEmitter<'_>,
        approver: Approver<'_>,
        work: impl FnOnce(Report, Option<Escalate>) -> anyhow::Result<Afterwards> + Send + 'static,
    ) -> Result<(), Error> {
        if self.busy.swap(true, Ordering::SeqCst) {
            return Err(Error::Busy(
                "System packages are already being changed.".to_owned(),
            ));
        }
        let _activity = self.idle.hold();
        let (sender, mut events) = mpsc::unbounded_channel();
        let steps = sender.clone();
        let report: Report = Arc::new(move |step: Step| {
            let _ = steps.send(Event::Step(step));
        });
        let escalate = approver.is_some().then(|| -> Escalate {
            let sender = sender.clone();
            Arc::new(move || {
                let (reply, answer) = std::sync::mpsc::channel();
                sender
                    .send(Event::Escalate(reply))
                    .map_err(|_| NotApproved)?;
                match answer.recv() {
                    Ok(true) => Ok(()),
                    _ => Err(NotApproved.into()),
                }
            })
        });
        drop(sender);
        let work = tokio::task::spawn_blocking(move || work(report, escalate));
        while let Some(event) = events.recv().await {
            match event {
                Event::Step(step) => {
                    let _ = Self::step(emitter, step.name()).await;
                }
                Event::Escalate(reply) => {
                    let approved = match approver {
                        Some((connection, header)) => {
                            luft_dbus::polkit::is_authorized(connection, header, CHANGE)
                                .await
                                .unwrap_or(false)
                        }
                        None => false,
                    };
                    let _ = reply.send(approved);
                }
            }
        }
        let result = work.await;
        self.busy.store(false, Ordering::SeqCst);
        let afterwards = result.map_err(|_| stopped())?.map_err(Error::from)?;
        let idle = self.idle.clone();
        tokio::spawn(async move {
            let _activity = idle.hold();
            match tokio::task::spawn_blocking(move || afterwards.finish()).await {
                Ok(Err(error)) => eprintln!("Finishing the change of system packages: {error:#}"),
                Err(_) => {
                    eprintln!("Finishing the change of system packages stopped unexpectedly.")
                }
                Ok(Ok(())) => {}
            }
        });
        Ok(())
    }

    async fn blocking<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
    ) -> Result<T, Error> {
        let _activity = self.idle.hold();
        tokio::task::spawn_blocking(work)
            .await
            .map_err(|_| stopped())?
            .map_err(Error::from)
    }
}

#[introspect]
#[interface(name = "com.lantharos.Packages1")]
impl Packages {
    #[zbus(signal)]
    async fn step(emitter: &SignalEmitter<'_>, step: &str) -> zbus::Result<()>;

    async fn list(&self) -> Result<String, Error> {
        self.blocking(changes::list).await
    }

    async fn rebuild(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            return Err(Error::not_authorized());
        }
        self.blocking(changes::rebuild).await
    }

    async fn update(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            Self::authorize(connection, &header, TOOLS).await?;
        }
        self.blocking(changes::update).await
    }

    async fn prepare(
        &self,
        names: Vec<String>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        allowed(|policy| policy.software.system_packages)?;
        Self::authorize(connection, &header, TOOLS).await?;
        if self.busy.load(Ordering::SeqCst) || luft_dbus::network::metered(connection).await {
            return Ok(());
        }
        let idle = self.idle.clone();
        tokio::spawn(async move {
            let _activity = idle.hold();
            if let Ok(Err(error)) =
                tokio::task::spawn_blocking(move || changes::prepare(&names)).await
            {
                eprintln!("Preparing system packages: {error:#}");
            }
        });
        Ok(())
    }

    async fn refresh_metadata(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        if luft_identity::caller::uid(connection, &header).await? != Some(0) {
            return Err(Error::not_authorized());
        }
        self.blocking(changes::clean).await?;
        if luft_dbus::network::metered(connection).await {
            return Ok(());
        }
        self.blocking(changes::refresh_metadata).await
    }

    async fn install(
        &self,
        names: Vec<String>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        allowed(|policy| policy.software.system_packages)?;
        Self::authorize(connection, &header, TOOLS).await?;
        self.change(
            &emitter,
            Some((connection, &header)),
            move |report, escalate| changes::change(&names, &[], escalate, report),
        )
        .await
    }

    async fn install_file(
        &self,
        package: OwnedFd,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        allowed(|policy| policy.software.system_packages)?;
        Self::authorize(connection, &header, CHANGE).await?;
        let package = File::from(std::os::fd::OwnedFd::from(package));
        self.change(&emitter, None, move |report, _| {
            changes::install_file(package, report)
        })
        .await
    }

    async fn remove(
        &self,
        names: Vec<String>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        Self::authorize(connection, &header, TOOLS).await?;
        self.change(
            &emitter,
            Some((connection, &header)),
            move |report, escalate| changes::change(&[], &names, escalate, report),
        )
        .await
    }

    async fn set_service(
        &self,
        unit: String,
        on: bool,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        Self::authorize(connection, &header, CHANGE).await?;
        self.blocking(move || changes::set_service(&unit, on)).await
    }

    async fn provider(&self, capability: String) -> Result<String, Error> {
        if capability.is_empty()
            || capability.len() > LONGEST_CAPABILITY
            || capability.starts_with('-')
        {
            return Err(Error::Failed(format!(
                "{capability} isn't something a package provides."
            )));
        }
        self.blocking(move || crate::build::provider(&capability))
            .await
            .map(Option::unwrap_or_default)
    }

    async fn describe_repository(
        &self,
        file: String,
        text: String,
        keys: BTreeMap<String, String>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        Self::refuse_sandboxed(connection, &header).await?;
        let _permit = self
            .describe_slots
            .clone()
            .acquire_owned()
            .await
            .map_err(|_| stopped())?;
        self.blocking(move || changes::describe_repository(&file, &text, &keys))
            .await
    }

    async fn add_repository(
        &self,
        file: String,
        text: String,
        keys: BTreeMap<String, String>,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        allowed(|policy| policy.software.package_sources)?;
        Self::authorize(connection, &header, SOURCES).await?;
        self.blocking(move || changes::add_repository(&file, &text, &keys))
            .await
    }

    #[allow(clippy::too_many_arguments)]
    async fn install_extension(
        &self,
        id: String,
        listing: Vec<u8>,
        listing_seal: Vec<u8>,
        keys: Vec<u8>,
        keys_seal: Vec<u8>,
        archive: OwnedFd,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let uid = Self::extension_caller(connection, &header).await?;
        let archive = File::from(std::os::fd::OwnedFd::from(archive));
        let listing = Signed {
            body: listing,
            seal: listing_seal,
        };
        let keys = Signed {
            body: keys,
            seal: keys_seal,
        };
        self.blocking(move || extensions::install(uid, &id, &listing, &keys, archive))
            .await
    }

    async fn remove_extension(
        &self,
        id: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let uid = Self::extension_caller(connection, &header).await?;
        self.blocking(move || extensions::remove(uid, &id)).await
    }

    async fn install_unreviewed_extension(
        &self,
        id: String,
        folder: OwnedFd,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let question =
            format!("Install a copy of {id} that runs inside Luft without being reviewed");
        let uid = approver(connection, &header, &question).await?;
        let folder = std::os::fd::OwnedFd::from(folder);
        self.blocking(move || Unreviewed::system().install_copy(uid, &id, folder.as_fd()))
            .await
    }

    async fn allow_extension_folder(
        &self,
        id: String,
        path: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let question = format!("Run {id} inside Luft from {path} without it being reviewed");
        let uid = approver(connection, &header, &question).await?;
        self.blocking(move || Unreviewed::system().allow_folder(uid, &id, &path))
            .await
    }

    async fn remove_unreviewed_extension(
        &self,
        id: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let uid = luft_identity::caller::uid(connection, &header)
            .await?
            .ok_or_else(Error::not_authorized)?;
        self.blocking(move || Unreviewed::system().remove(uid, &id))
            .await
    }

    async fn remove_repository(
        &self,
        file: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        #[zbus(signal_emitter)] emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        Self::authorize(connection, &header, SOURCES).await?;
        self.change(&emitter, None, move |report, _| {
            changes::remove_repository(&file, report)
        })
        .await
    }
}
