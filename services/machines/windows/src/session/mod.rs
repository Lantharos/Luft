//! What runs in the session of the person signed in, started by the service
//! for each request: their apps, opening one, and their windows. Answers go
//! to standard output as one JSON value per line.

pub mod apps;
mod icon;
pub mod seamless;
mod window;
pub mod windows;

use std::io::{self, Write};

use ::windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx};

fn com() -> io::Result<()> {
    // SAFETY: called once at the start of the helper's only thread.
    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }
        .ok()
        .map_err(io::Error::from)
}

fn say(value: &impl serde::Serialize) -> io::Result<()> {
    let mut stdout = io::stdout().lock();
    serde_json::to_writer(&mut stdout, value)?;
    stdout.write_all(b"\n")?;
    stdout.flush()
}
