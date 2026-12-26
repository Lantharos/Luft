#[derive(zbus::DBusError, Debug)]
#[zbus(prefix = "com.lantharos.Updater1.Error")]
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
        Self::Failed(error.to_string())
    }
}

impl From<zbus::fdo::Error> for Error {
    fn from(error: zbus::fdo::Error) -> Self {
        Self::ZBus(error.into())
    }
}
