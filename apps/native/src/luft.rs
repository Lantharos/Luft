use adler::Builder;

/// What all of Luft's apps share.
pub fn luft(app: Builder) -> Builder {
    let mut app = app.plugin(kontur::plugin);
    if let Ok(language) = std::env::var("LUFT_LOCALE") {
        app = app.language(language);
    }
    let apart = if std::env::var("GSETTINGS_BACKEND").as_deref() == Ok("memory") {
        "preview"
    } else if luft_policy::kiosk_unlocked(rustix::process::getuid().as_raw()) {
        "administrator"
    } else {
        return app;
    };
    let name = format!("{}.{apart}", app.id());
    app.instance(name)
}
