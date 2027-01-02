//! Windows that belong to one machine.

use adler::{App, Topic, command};

const ALONE: &str = "--machine";

/// The machine the window belongs to, when it isn't Terrarium's main one.
pub static ONLY: Topic<Option<String>> = Topic::new("only").from_setup();

/// A machine with a window of its own.
pub struct Alone {
    pub id: String,
    pub name: String,
}

pub fn alone() -> Option<Alone> {
    let mut arguments = std::env::args().skip(1);
    (arguments.next()? == ALONE).then_some(())?;
    Some(Alone {
        id: arguments.next()?,
        name: arguments.next()?,
    })
}

/// Opens a window for one machine. It has a program of its own, so it stays when this one closes.
#[command]
pub async fn pop_out(app: App, id: String, name: String) -> std::io::Result<()> {
    let mut window = tokio::process::Command::new("/proc/self/exe");
    window.args([ALONE, &id, &name]);
    if let Some(token) = app.activation_token().await {
        window.env("XDG_ACTIVATION_TOKEN", token);
    }
    let mut window = window.spawn()?;
    adler::spawn(async move { window.wait().await });
    Ok(())
}
