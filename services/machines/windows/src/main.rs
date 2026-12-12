//! Luft's guest agent for Windows machines. Installed as the `LuftGuest`
//! service, it listens on vsock port 7100 through the viosock driver and
//! answers the machines service the way `luft-guest` does on Luft, and also
//! lists and opens the apps of the person signed in and shows their windows
//! on the desktop of the computer running the machine. What has to happen on
//! their desktop runs as `luft-guest-windows session ...` in their session.

#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(any(windows, test))]
mod damage;
#[cfg(any(windows, test))]
mod line;
#[cfg(any(windows, test))]
mod path;
#[cfg(any(windows, test))]
mod room;
#[cfg(windows)]
mod service;
#[cfg(windows)]
mod session;
#[cfg(any(windows, test))]
mod smbios;

#[cfg(windows)]
fn main() -> std::process::ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let arguments: Vec<&str> = arguments.iter().map(String::as_str).collect();
    let done = match arguments.as_slice() {
        ["service"] => service::run(),
        ["install"] => service::install::install(),
        ["session", "apps"] => session::apps::list(),
        ["session", "launch", app] => session::apps::launch(app),
        ["session", "windows"] => session::windows::watch(),
        ["session", "seamless"] => session::seamless::run(),
        _ => Err(std::io::Error::other(
            "Usage: luft-guest-windows service | install | session apps | session launch APP | session windows | session seamless",
        )),
    };
    match done {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            std::process::ExitCode::FAILURE
        }
    }
}

#[cfg(not(windows))]
fn main() -> std::process::ExitCode {
    eprintln!("luft-guest-windows only runs inside Windows");
    std::process::ExitCode::from(2)
}
