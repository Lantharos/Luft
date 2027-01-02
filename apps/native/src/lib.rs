mod activation;
mod appearance;
pub mod apps;
mod bridge;
mod locale;
mod palette;
mod session;
pub mod text;
pub mod video;

use adler::shell::{AppOptions, Interface, Role};
use adler::{Builder, Topic};
use serde_json::Value;

use bridge::Bridge;
pub use bridge::Sender;
pub use locale::App;

pub use activation::run;

/// The colours Roof made of the wallpaper, for each scheme.
static PALETTE: Topic<Value> = Topic::new("kontur.palette");
/// Whether windows have square corners.
static SQUARE: Topic<bool> = Topic::new("kontur.square");

/// What all of Luft's apps share.
pub fn luft(app: Builder) -> Builder {
    locale::follow_system();
    app.executor(|app| gio::glib::MainContext::new().block_on(app))
        .setup_async(async |app| {
            let corners = app.clone();
            app.manage(appearance::corners(move |square| {
                corners.send(&SQUARE, &square)
            }));
            let palette = app.clone();
            app.manage(palette::observe(move |colors| palette.send(&PALETTE, colors)).await);
            Ok(())
        })
}

pub fn run_window<Handler: FnMut(&str, &str) + 'static>(
    app: App<'_>,
    dialog: Option<(String, String)>,
    size: (u32, u32),
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::shell::Error> {
    let role = dialog.map(|(title, parent)| Role::Dialog {
        title,
        app_id: format!("com.lantharos.{}", app.slug),
        parent,
    });
    host(
        app,
        role,
        size,
        gio::glib::MainContext::default(),
        interface,
        start,
    )
}

pub fn run_independent<Handler: FnMut(&str, &str) + 'static>(
    app: App<'_>,
    role: Option<Role>,
    size: (u32, u32),
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::shell::Error> {
    host(
        app,
        role,
        size,
        gio::glib::MainContext::new(),
        interface,
        start,
    )
}

fn host<Handler: FnMut(&str, &str) + 'static>(
    app: App<'_>,
    role: Option<Role>,
    (width, height): (u32, u32),
    context: gio::glib::MainContext,
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::shell::Error> {
    locale::follow_system();
    let slug = app.slug;
    let app_id = format!("com.lantharos.{slug}");
    let session = if role.is_none() {
        session::Session::start(&app_id)
            .inspect_err(|error| eprintln!("Could not open window state: {error}"))
            .ok()
    } else {
        None
    };
    let role = role.unwrap_or_else(|| Role::Toplevel {
        title: app.title.clone(),
        min_size: (0, 0),
        tag: session.as_ref().map(|window| window.tag.clone()),
        app_id,
    });
    let bridge = Bridge::new(start, session.as_ref(), context)?;
    bridge.sender.send("adler.messages", &app.messages());
    if let Some(state) = bridge.sender.restored() {
        bridge.sender.send("window.restored", state);
    }
    let result = adler::shell::run_script(
        AppOptions {
            role,
            width,
            height,
            list_toplevels: false,
            reopen_lost: false,
        },
        interface,
        vec![Box::new(bridge)],
    );
    if let Some(session) = session {
        session.finish(result.is_ok());
    }
    result
}
