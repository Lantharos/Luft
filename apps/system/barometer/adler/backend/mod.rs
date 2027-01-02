mod measuring;
mod settings;
mod tasks;

use adler::{Builder, commands, events, topics};

/// What the interface asks of this computer.
pub fn backend(app: Builder) -> Builder {
    app.commands(commands![
        measuring::measure,
        settings::change_settings,
        tasks::signal,
        tasks::stop,
        tasks::set_priority,
        tasks::details,
        tasks::open_app,
    ])
    .topics(topics![measuring::DEVICES, settings::SETTINGS])
    .events(events![measuring::MEASURED])
    .setup(|app| {
        let interval = settings::load(&app);
        measuring::start(&app, interval);
        Ok(())
    })
}
