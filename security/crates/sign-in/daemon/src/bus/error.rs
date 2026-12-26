use std::io;

#[derive(zbus::DBusError, Debug)]
#[zbus(prefix = "com.lantharos.SignIn1.Error")]
pub enum Error {
    #[zbus(error)]
    ZBus(zbus::Error),
    NotAuthorized,
    NoKey,
    NoCard,
    WrongPin,
    Blocked,
    PinTooSimple,
    TimedOut,
    AlreadyEnrolled,
    NothingElse,
    KeyNotAllowed,
    KeyUnverified,
    KeyCompromised,
    Managed(String),
    Failed(String),
}

impl Error {
    pub fn managed() -> Self {
        Self::Managed(luft_policy::MANAGED.into())
    }
}

luft_dbus::denied!(Error::NotAuthorized);

impl From<io::Error> for Error {
    fn from(error: io::Error) -> Self {
        eprintln!("Couldn't save how someone signs in: {error}");
        Self::Failed("The change couldn't be saved".into())
    }
}
