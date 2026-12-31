#[derive(zbus::DBusError, Debug)]
#[zbus(prefix = "com.lantharos.Packages1.Error")]
pub enum Error {
    #[zbus(error)]
    ZBus(zbus::Error),
    NotAuthorized(String),
    Busy(String),
    Managed(String),
    Failed(String),
}

impl Error {
    pub fn not_authorized() -> Self {
        Self::NotAuthorized("You aren't allowed to do this.".to_owned())
    }

    pub fn managed() -> Self {
        Self::Managed(luft_policy::MANAGED.to_owned())
    }
}

luft_dbus::denied!(Error::not_authorized());

impl From<anyhow::Error> for Error {
    fn from(error: anyhow::Error) -> Self {
        eprintln!("{error:#}");
        if error
            .downcast_ref::<crate::changes::NotApproved>()
            .is_some()
        {
            return Self::not_authorized();
        }
        Self::Failed(format!("{error:#}"))
    }
}

impl From<zbus::fdo::Error> for Error {
    fn from(error: zbus::fdo::Error) -> Self {
        Self::ZBus(error.into())
    }
}
