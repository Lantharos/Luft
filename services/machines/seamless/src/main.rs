//! Shows the windows of a Windows machine as windows of the desktop: each
//! of its windows gets one here, drawn straight from the memory the machine
//! shares, with input, focus and the clipboard going back to it. Started
//! by the user's systemd for each machine with the setting on.

mod clipboard;
mod cursor;
mod guest;
mod handlers;
mod input;
mod protocols;
mod state;
mod windows;

use std::os::unix::net::UnixStream;

use anyhow::{Context, Result, anyhow};
use luft_machines::client;
use luft_machines::seamless::FromGuest;
use smithay_client_toolkit::reexports::calloop::EventLoop;
use smithay_client_toolkit::reexports::calloop::channel::Event;
use smithay_client_toolkit::reexports::calloop_wayland_source::WaylandSource;
use wayland_client::Connection;
use wayland_client::globals::registry_queue_init;

use guest::Guest;
use state::Seamless;

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let arguments: Vec<&str> = arguments.iter().map(String::as_str).collect();
    let done = match arguments.as_slice() {
        ["launch", machine, app] => launch(machine, app),
        [machine] => show(machine),
        _ => Err(anyhow!("Usage: luft-seamless MACHINE | launch MACHINE APP")),
    };
    if let Err(error) = done {
        eprintln!("{error:#}");
        std::process::exit(1);
    }
}

fn runtime() -> Result<tokio::runtime::Runtime> {
    Ok(tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?)
}

/// Opens an app of a machine from the app launcher, waking the machine
/// first when it's off or asleep.
fn launch(machine: &str, app: &str) -> Result<()> {
    runtime()?
        .block_on(client::launch(machine, app))
        .map_err(|refused| anyhow!(refused.message))
}

fn show(machine: &str) -> Result<()> {
    let (stream, memory) = runtime()?
        .block_on(client::open_seamless(machine))
        .map_err(|refused| anyhow!(refused.message))?;
    let (guest, said) = Guest::open(UnixStream::from(stream))?;
    let connection = Connection::connect_to_env().context("The desktop can't be reached")?;
    let (globals, queue) = registry_queue_init(&connection)?;
    let mut events: EventLoop<Seamless> = EventLoop::try_new()?;
    let qh = queue.handle();
    WaylandSource::new(connection, queue)
        .insert(events.handle())
        .map_err(|error| anyhow!("The desktop can't be listened to: {error}"))?;
    let mut state = Seamless::new(
        machine.to_owned(),
        guest,
        &memory,
        &globals,
        qh,
        events.handle(),
    )?;
    let signal = events.get_signal();
    events
        .handle()
        .insert_source(said, move |event, (), state| match event {
            Event::Msg(message) => state.heard(message),
            Event::Closed => signal.stop(),
        })
        .map_err(|error| anyhow!("The guest can't be listened to: {error}"))?;
    events.run(None, &mut state, |_| {})?;
    Err(anyhow!("The machine's windows ended"))
}

impl Seamless {
    fn heard(&mut self, message: FromGuest) {
        match message {
            FromGuest::Screen { scale, .. } => self.guest_scale_changed(scale),
            FromGuest::Shown { window } => self.show(window),
            FromGuest::Changed { window } => self.change(window),
            FromGuest::Hidden { id } => self.hide(id),
            FromGuest::Focused { id } => self.activate(id),
            FromGuest::Frame {
                id,
                offset,
                width,
                height,
                stride,
                damage,
            } => self.draw(id, offset, (width, height), stride, &damage),
            FromGuest::Cursor { cursor } => self.cursor_changed(cursor),
            FromGuest::Area { id, serial, area } => self.answered(id, serial, area),
            FromGuest::Clipboard { text } => self.guest_copied(text),
        }
    }
}
