mod bus;
mod bytes;
mod card;
mod fido;
mod keyring;
mod present;
mod rules;
mod sessions;
mod store;
mod usb;
mod verify;
mod watch;
mod ways;

use std::os::fd::FromRawFd;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, bail};
use luft_dbus::idle::Idle;
use tokio::net::UnixListener;

use bus::{NAME, PATH, SignIn};
use verify::Verifier;
use watch::Watches;

const IDLE_TIMEOUT: Duration = Duration::from_secs(60);
const LISTEN_FD: i32 = 3;

fn main() -> anyhow::Result<()> {
    luft_dbus::panics::report();
    let mut arguments = std::env::args().skip(1);
    match arguments.next().as_deref() {
        None => serve(),
        Some("retire-account") => {
            let uid = arguments.next().context("Missing account UID")?.parse()?;
            store::Store::system().change(uid, |person| *person = store::Person::default())?;
            Ok(())
        }
        Some(argument) => bail!("Unknown argument {argument}"),
    }
}

fn activated_listener() -> Option<std::os::unix::net::UnixListener> {
    let pid = std::env::var("LISTEN_PID").ok()?.parse::<u32>().ok()?;
    let count = std::env::var("LISTEN_FDS").ok()?.parse::<i32>().ok()?;
    (pid == std::process::id() && count == 1)
        .then(|| unsafe { std::os::unix::net::UnixListener::from_raw_fd(LISTEN_FD) })
}

#[tokio::main]
async fn serve() -> anyhow::Result<()> {
    let idle = Arc::new(Idle::default());
    let watches = Arc::new(Watches::default());
    let connection = zbus::connection::Builder::system()
        .serve_at(PATH, SignIn::new(idle.clone(), watches.clone()))
        .name(NAME)
        .build()
        .await?;
    watches.rearm(&connection, &idle).await;
    let verifier = Arc::new(Verifier {
        connection: connection.clone(),
        idle: idle.clone(),
        watches,
    });
    let listening = async {
        match activated_listener() {
            Some(listener) => {
                listener.set_nonblocking(true)?;
                verifier.serve(UnixListener::from_std(listener)?).await
            }
            None => std::future::pending().await,
        }
    };
    tokio::select! {
        () = idle.wait(IDLE_TIMEOUT) => {}
        served = listening => served?,
    }
    connection.release_name(NAME).await?;
    Ok(())
}
