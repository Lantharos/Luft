#[derive(zbus::DBusError, Debug)]
#[zbus(prefix = "com.lantharos.Printers1.Error")]
pub enum Error {
    #[zbus(error)]
    ZBus(zbus::Error),
    NotAuthorized(String),
    Failed(String),
}

luft_dbus::denied!(Error::NotAuthorized(
    "You aren't allowed to change printers.".to_owned()
));

impl From<std::io::Error> for Error {
    fn from(error: std::io::Error) -> Self {
        eprintln!("{error}");
        Self::Failed(error.to_string())
    }
}
