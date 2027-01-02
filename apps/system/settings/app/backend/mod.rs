mod changes;
mod computer;
mod connections;
mod devices;
mod extensions;
mod folders;
mod page;
mod personalization;
mod protection;
mod settings;
mod system;

use adler::{App, Builder, Topic};
use serde::Serialize;

/// Everything the interface asks for, page by page.
pub fn backend(app: Builder) -> Builder {
    app.plugin(computer::computer)
        .plugin(settings::settings)
        .plugin(page::pages)
        .plugin(extensions::extensions)
        .plugin(connections::connections)
        .plugin(devices::devices)
        .plugin(personalization::personalization)
        .plugin(protection::protection)
        .plugin(system::system)
}

/// Whether this is only to look at, so that nothing outside the window may change.
fn preview() -> bool {
    std::env::var_os("GSETTINGS_BACKEND").is_some_and(|backend| backend == "memory")
}

/// Commands that change more than settings, which a preview goes without.
fn outside<Command>(commands: impl IntoIterator<Item = Command>) -> impl Iterator<Item = Command> {
    commands.into_iter().filter(|_| !preview())
}

/// Refuses to change what an organization decided.
fn unless_managed(managed: bool) -> Result<(), String> {
    if managed {
        Err(luft_policy::MANAGED.to_owned())
    } else {
        Ok(())
    }
}

/// Waits for what follows a topic, which says that there is nothing once that fails.
async fn following<T: Serialize>(
    app: &App,
    topic: &'static Topic<Option<T>>,
    source: impl Future<Output = Result<(), String>>,
) {
    if let Err(error) = source.await {
        eprintln!("Can’t follow this page: {error}");
        app.send(topic, &None);
    }
}
