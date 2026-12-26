use std::io;

#[derive(zbus::DBusError, Debug)]
#[zbus(prefix = "com.lantharos.UsbProtection1.Error")]
pub enum Error {
    #[zbus(error)]
    ZBus(zbus::Error),
    NotAuthorized(String),
    Failed(String),
    Gone(String),
    Unknown(String),
    Managed(String),
}

impl Error {
    pub fn not_authorized() -> Self {
        Self::NotAuthorized("You aren't allowed to change this".into())
    }

    pub fn managed() -> Self {
        Self::Managed(luft_policy::MANAGED.into())
    }

    pub fn gone() -> Self {
        Self::Gone("The device was unplugged or changed".into())
    }

    pub fn unknown_mode(name: &str) -> Self {
        Self::Unknown(format!("“{name}” isn't a USB protection mode"))
    }
}

luft_dbus::denied!(Error::not_authorized());

impl From<io::Error> for Error {
    fn from(error: io::Error) -> Self {
        eprintln!("Couldn't save the USB protection setting: {error}");
        Self::Failed("The setting couldn't be saved".into())
    }
}
