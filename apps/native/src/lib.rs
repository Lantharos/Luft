mod appearance;
mod bridge;
mod locale;
mod palette;
mod session;

use adler::{AppOptions, Interface, Role};

use bridge::Bridge;
pub use bridge::Sender;

pub fn run<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    size: (u32, u32),
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    run_window(name, None, size, interface, start)
}

pub fn run_window<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    dialog: Option<(String, String)>,
    size: (u32, u32),
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    let role = dialog.map(|(title, parent)| Role::Dialog {
        title,
        app_id: format!("com.lantharos.{}.adler", name.to_lowercase()),
        parent,
    });
    host(
        name,
        role,
        size,
        gio::glib::MainContext::default(),
        interface,
        start,
    )
}

pub fn run_independent<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    role: Option<Role>,
    size: (u32, u32),
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    host(
        name,
        role,
        size,
        gio::glib::MainContext::new(),
        interface,
        start,
    )
}

fn host<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    role: Option<Role>,
    (width, height): (u32, u32),
    context: gio::glib::MainContext,
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    let slug = name.to_lowercase();
    let app_id = format!("com.lantharos.{slug}.adler");
    let session = if role.is_none() {
        session::Session::start(&app_id)
            .inspect_err(|error| eprintln!("Could not open window state: {error}"))
            .ok()
    } else {
        None
    };
    let role = role.unwrap_or_else(|| Role::Toplevel {
        title: name.into(),
        tag: session.as_ref().map(|window| window.tag.clone()),
        app_id,
    });
    let bridge = Bridge::new(start, session.as_ref(), context)?;
    let messages = locale::load(&slug)?;
    bridge.sender.send("porcelain.locale", &messages);
    if let Some(state) = bridge.sender.restored() {
        bridge.sender.send("window.restored", state);
    }
    let result = adler::run_script(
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
