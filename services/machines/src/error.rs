luft_dbus::errors!("com.lantharos.Machines1.Error" {
    Gone,
    NeedsReview,
    NotNow,
    Unsupported,
    Invalid,
});

pub fn gone() -> anyhow::Error {
    Error::Gone("That machine isn't there anymore.".to_owned()).into()
}

pub fn not_now(message: impl Into<String>) -> anyhow::Error {
    Error::NotNow(message.into()).into()
}

pub fn invalid(message: impl Into<String>) -> anyhow::Error {
    Error::Invalid(message.into()).into()
}

pub fn unsupported(message: impl Into<String>) -> anyhow::Error {
    Error::Unsupported(message.into()).into()
}
