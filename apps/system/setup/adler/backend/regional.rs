use adler::{App, command};
use setup_lib::regional::{self, Catalog, Standing};

/// What this computer already speaks, types and goes by.
#[command]
pub async fn standing() -> Result<Standing, String> {
    regional::standing().await
}

/// The keyboards and time zones there are, in the language in use.
#[command]
pub fn catalog() -> Catalog {
    regional::catalog()
}

/// What a keyboard’s letter keys type, from the top left.
#[command]
pub fn letters(layout: String, variant: String) -> String {
    regional::letters(&layout, &variant)
}

/// The time zone the network says this computer is in, when it’s online.
#[command]
pub async fn locate() -> Result<Option<String>, String> {
    regional::locate().await
}

#[command]
pub async fn set_keyboard(layout: String, variant: String) -> Result<(), String> {
    regional::set_keyboard(&layout, &variant).await
}

#[command]
pub async fn set_zone(zone: String) -> Result<(), String> {
    regional::set_zone(&zone).await
}

/// Has Setup and everything else on this computer speak a language, given as its locale.
#[command]
pub async fn use_language(app: App, locale: String) -> Result<(), String> {
    app.use_language(&regional::tag(&locale));
    regional::use_language(&locale).await
}

/// The country this computer is in, when nobody chose whose formats to follow yet.
#[command]
pub async fn country_without_formats() -> Result<Option<String>, String> {
    regional::unset_country().await
}

#[command]
pub fn set_formats(region: String) -> Result<(), String> {
    regional::set_formats(&region)
}
