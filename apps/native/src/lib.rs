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
    let slug = name.to_lowercase();
    let bridge = Bridge::new(start)?;
    let messages = locale::load(&slug)?;
    bridge.sender.send("porcelain.locale", &messages);
    adler::run_script(
        AppOptions {
            role: Role::Toplevel {
                title: name.into(),
                app_id: format!("com.lantharos.{slug}.adler"),
            },
            width: 1036,
            height: 672,
            list_toplevels: false,
            reopen_lost: false,
        },
        interface,
        vec![Box::new(bridge)],
    )
}
