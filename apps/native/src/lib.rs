mod appearance;
mod bridge;
mod locale;

use adler::{AppOptions, Interface, Role};

use bridge::Bridge;
pub use bridge::Sender;

pub fn run<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    run_window(name, None, interface, start)
}

pub fn run_window<Handler: FnMut(&str, &str) + 'static>(
    name: &'static str,
    dialog: Option<(String, String)>,
    interface: Interface,
    start: impl FnOnce(Sender) -> Handler + Send + 'static,
) -> Result<(), adler::Error> {
    let slug = name.to_lowercase();
    let app_id = format!("com.lantharos.{slug}.adler");
    let role = match dialog {
        Some((title, parent)) => Role::Dialog {
            title,
            app_id,
            parent,
        },
        None => Role::Toplevel {
            title: name.into(),
            app_id,
        },
    };
    let bridge = Bridge::new(start)?;
    let messages = locale::load(&slug)?;
    bridge.sender.send("porcelain.locale", &messages);
    adler::run_script(
        AppOptions {
            role,
            width: 1036,
            height: 672,
            list_toplevels: false,
            reopen_lost: false,
        },
        interface,
        vec![Box::new(bridge)],
    )
}
