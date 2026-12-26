mod account;
mod browser;
mod escape;
mod home;
mod logind;
mod reset;
mod service;
mod unlocked;

use std::process::ExitCode;
use std::sync::{Arc, Mutex};

use anyhow::{Result, ensure};
use futures_util::StreamExt;
use luft_policy::{Follow, Policy};
use tokio::process::Command;
use tokio::signal::unix::{SignalKind, signal};
use zbus::Connection;

use logind::ManagerProxy;
use reset::{Resets, SystemdProxy};
use service::{Kiosk, NAME, PATH};

const NEEDED: &str = "--needed";
const STORAGE: &str = "trustd-kiosk.service";

/// Whether anything is there to look after: a kiosk, one-app accounts or an account an
/// administrator unlocked.
fn needed(policy: &Policy) -> bool {
    policy.kiosk.running().is_some() || !policy.one_app.accounts.is_empty() || unlocked::any()
}

async fn prepare(connection: &Connection, name: &str) -> Result<()> {
    let account = account::ensure(name).await?;
    open_storage().await?;
    reset::prepare(connection, &account).await
}

/// Opens this computer's own storage, which holds the kiosk's home when homes are encrypted.
async fn open_storage() -> Result<()> {
    if !luft_storage::encrypted_homes() {
        return Ok(());
    }
    let status = Command::new("systemctl")
        .args(["start", STORAGE])
        .status()
        .await?;
    ensure!(
        status.success(),
        "This computer's storage didn't open: {status}"
    );
    Ok(())
}

async fn reload(connection: &Connection) -> zbus::Result<()> {
    SystemdProxy::new(connection).await?.reload().await
}

/// Makes the kiosk's account and gives a web kiosk its browser policy.
async fn apply(connection: &Connection, policy: &Policy) {
    if let Some((name, _)) = policy.kiosk.running()
        && let Err(error) = prepare(connection, name).await
    {
        eprintln!("Couldn't get the kiosk ready: {error:#}");
    }
    match browser::apply(policy) {
        Ok(true) => {
            if let Err(error) = reload(connection).await {
                eprintln!("systemd didn't take the kiosk's browser policy: {error}");
            }
        }
        Ok(false) => {}
        Err(error) => eprintln!("Couldn't give the kiosk its browser policy: {error:#}"),
    }
}

async fn run() -> Result<()> {
    luft_dbus::panics::report();
    let mut follow = Follow::start()?;
    let policy = Arc::new(Mutex::new(follow.current().clone()));
    let resets = Arc::new(Resets::default());
    let kiosk = Kiosk {
        policy: policy.clone(),
        resets: resets.clone(),
    };
    let connection = zbus::connection::Builder::system()
        .serve_at(PATH, kiosk)
        .build()
        .await?;
    apply(&connection, follow.current()).await;
    connection.request_name(NAME).await?;
    let watching = connection.clone();
    tokio::spawn(async move {
        if let Err(error) = escape::watch(watching).await {
            eprintln!("Stopped watching for administrators' keys and cards: {error:#}");
        }
    });
    let mut removed = ManagerProxy::new(&connection)
        .await?
        .receive_user_removed()
        .await?;
    let mut terminate = signal(SignalKind::terminate())?;
    loop {
        tokio::select! {
            changed = follow.changed() => {
                changed?;
                let current = follow.current();
                apply(&connection, current).await;
                *policy.lock().expect("policy lock") = current.clone();
                if !needed(current) {
                    return Ok(());
                }
            }
            Some(signal) = removed.next() => {
                let uid = signal.args()?.uid;
                unlocked::lock(uid).await?;
                let kiosk = Kiosk::account(&policy.lock().expect("policy lock"));
                if let Some(account) = kiosk.filter(|account| account.uid == uid) {
                    tokio::spawn(resets.clone().run(connection.clone(), account));
                }
            }
            _ = terminate.recv() => return Ok(()),
        }
    }
}

fn main() -> ExitCode {
    if std::env::args().nth(1).as_deref() == Some(NEEDED) {
        return if needed(&Policy::load()) {
            ExitCode::SUCCESS
        } else {
            ExitCode::FAILURE
        };
    }
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("a runtime");
    match runtime.block_on(run()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error:#}");
            ExitCode::FAILURE
        }
    }
}
