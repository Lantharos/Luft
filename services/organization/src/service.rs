use std::sync::Arc;

use luft_dbus::idle::Idle;
use luft_dbus::polkit;
use luft_dbus_macros::introspect;
use luft_organization::{Enrollment, Membership};
use luft_trust::{TRUST, get, group};
use zbus::message::Header;
use zbus::{Connection, interface};

pub const NAME: &str = "com.lantharos.Organization1";
pub const PATH: &str = "/com/lantharos/Organization1";
const MANAGE: &str = "com.lantharos.organization.manage";

luft_dbus::errors!("com.lantharos.Organization1.Error" {
    Refused,
});

impl From<luft_organization::Error> for Error {
    fn from(error: luft_organization::Error) -> Self {
        Self::Refused(error.to_string())
    }
}

async fn check_encryption(enrollment: &Enrollment) -> Result<(), Error> {
    let rules = enrollment.decided().encryption;
    if !rules.needs_recovery() {
        return Ok(());
    }
    let properties = TRUST
        .read()
        .await
        .map_err(|error| Error::Refused(error.to_string()))?
        .ok_or_else(|| Error::Refused(luft_trust::unavailable()))?;
    let disk = group(&properties, "Disk");
    if get::<bool>(&disk, "PrivateHomes") != Some(true) {
        return Err(Error::Refused(
            "This organization requires individually encrypted homes.".into(),
        ));
    }
    if rules.trusted_startup_required
        && (get::<bool>(&disk, "TpmUnlocks") != Some(true)
            || get::<String>(&properties, "SecureBoot").as_deref() != Some("on"))
    {
        return Err(Error::Refused(
            "This organization requires trusted startup. Check Secure Boot and the TPM first."
                .into(),
        ));
    }
    Ok(())
}

pub struct Organization {
    idle: Arc<Idle>,
}

impl Organization {
    pub fn new(idle: Arc<Idle>) -> Self {
        Self { idle }
    }

    fn current(&self) -> Option<Enrollment> {
        let _activity = self.idle.hold();
        Membership::system().current()
    }
}

#[introspect]
#[interface(name = "com.lantharos.Organization1")]
impl Organization {
    /// Joins the organization of an enrollment file and pins its key.
    async fn join(
        &self,
        enrollment: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        polkit::authorize(connection, &header, MANAGE).await?;
        let enrollment = Enrollment::read(&enrollment)?;
        check_encryption(&enrollment).await?;
        Membership::system().join(enrollment)?;
        Ok(())
    }

    /// Leaves the organization with a release file it signed for this computer or all of them.
    async fn leave(
        &self,
        release: String,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        let _activity = self.idle.hold();
        polkit::authorize(connection, &header, MANAGE).await?;
        Membership::system().leave(&release, &luft_organization::computer()?)?;
        Ok(())
    }

    /// The organization this computer belongs to, or nothing.
    #[zbus(property)]
    async fn name(&self) -> String {
        self.current()
            .map(|enrollment| enrollment.name)
            .unwrap_or_default()
    }

    /// Where the organization's newest policy comes from.
    #[zbus(property)]
    async fn address(&self) -> String {
        self.current()
            .map(|enrollment| enrollment.address)
            .unwrap_or_default()
    }

    /// The fingerprint of the key this computer pinned.
    #[zbus(property)]
    async fn key(&self) -> String {
        self.current()
            .map(|enrollment| enrollment.key.id())
            .unwrap_or_default()
    }

    /// The serial of the policy this computer has.
    #[zbus(property)]
    async fn serial(&self) -> u64 {
        self.current().map_or(0, |enrollment| enrollment.serial)
    }

    /// The id release files name this computer by.
    #[zbus(property)]
    async fn computer(&self) -> String {
        luft_organization::computer().unwrap_or_default()
    }
}
