//! Stands in for `flatpak-spawn` in every AppImage's sandbox, where the
//! image links it. Libraries that find `.flatpak-info` there, such as glycin
//! when GTK draws an icon, start their helpers with it, and it asks the
//! sandbox's own portal to start them in a sandbox nested in the app's.

mod bus;
mod request;

use std::os::unix::net::UnixStream;
use std::path::Path;

use bus::Bus;
use request::Request;

use crate::portal::message::Outgoing;
use crate::portal::{PATH, PORTAL_NAME};

pub const FLATPAK_SPAWN: &str = "flatpak-spawn";
const SANDBOX_INFO: &str = "/.flatpak-info";
const FAILED: i32 = 1;
const SIGNALED: i32 = 128;
const FORWARDED_SIGNALS: [libc::c_int; 6] = [
    libc::SIGHUP,
    libc::SIGINT,
    libc::SIGQUIT,
    libc::SIGTERM,
    libc::SIGUSR1,
    libc::SIGUSR2,
];

fn exit_code(status: u32) -> i32 {
    let status = status as i32;
    if libc::WIFEXITED(status) {
        libc::WEXITSTATUS(status)
    } else {
        SIGNALED + libc::WTERMSIG(status)
    }
}

fn forwarded_signals() -> libc::sigset_t {
    unsafe {
        let mut set = std::mem::zeroed();
        libc::sigemptyset(&raw mut set);
        for number in FORWARDED_SIGNALS {
            libc::sigaddset(&raw mut set, number);
        }
        set
    }
}

/// Passes the signals `flatpak-spawn` gets on to the process it started, as
/// the real one does.
fn forward_signals(stream: UnixStream, pid: u32, signals: libc::sigset_t, first_serial: u32) {
    std::thread::spawn(move || {
        for serial in first_serial.. {
            let mut number = 0;
            if unsafe { libc::sigwait(&raw const signals, &raw mut number) } != 0 {
                return;
            }
            let call = Outgoing::method_call(PORTAL_NAME, PATH, PORTAL_NAME, "SpawnSignal")
                .with_body("uub", &(pid, number as u32, false));
            if bus::send(&stream, &call, serial).is_err() {
                return;
            }
        }
    });
}

fn spawn(request: &Request) -> Result<i32, String> {
    let signals = forwarded_signals();
    unsafe { libc::pthread_sigmask(libc::SIG_BLOCK, &raw const signals, std::ptr::null_mut()) };
    let mut bus = Bus::connect()?;
    let call = Outgoing::method_call(PORTAL_NAME, PATH, PORTAL_NAME, "Spawn")
        .with_body("ayaaya{uh}a{ss}ua{sv}", &request.arguments()?);
    let (pid,): (u32,) = bus.call(&call)?;
    forward_signals(bus.writer()?, pid, signals, bus.next_serial());
    bus.exited(pid).map(exit_code)
}

/// Starts the command through the portal, waits for it and returns its exit
/// status.
pub fn run(arguments: &[String]) -> i32 {
    if !Path::new(SANDBOX_INFO).exists() {
        eprintln!("{FLATPAK_SPAWN}: This only works inside an app's sandbox.");
        return FAILED;
    }
    Request::read(arguments)
        .and_then(|request| spawn(&request))
        .unwrap_or_else(|error| {
            eprintln!("{FLATPAK_SPAWN}: {error}");
            FAILED
        })
}
