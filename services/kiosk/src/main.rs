mod account;
mod home;
mod logind;
mod reset;
mod service;
mod unlocked;

use std::process::ExitCode;
use std::sync::{Arc, Mutex};

use anyhow::Result;
use futures_util::StreamExt;
use luft_policy::{Follow, Policy};
use tokio::signal::unix::{SignalKind, signal};

use logind::ManagerProxy;
use reset::Resets;
use service::{Kiosk, NAME, PATH};

const NEEDED: &str = "--needed";

/// Whether anything is there to look after: a kiosk, one-app accounts or an account an
/// administrator unlocked.
fn needed(policy: &Policy) -> bool {
    policy.kiosk.running().is_some() || !policy.one_app.accounts.is_empty() || unlocked::any()
}

async fn ensure_account(policy: &Policy) {
    if let Some((name, _)) = policy.kiosk.running()
        && let Err(error) = account::ensure(name).await
    {
        eprintln!("{error:#}");
    }
}

async fn run() -> Result<()> {
    luft_dbus::panics::report();
    let mut follow = Follow::start()?;
    ensure_account(follow.current()).await;
    let policy = Arc::new(Mutex::new(follow.current().clone()));
    let resets = Arc::new(Resets::default());
    let kiosk = Kiosk {
        policy: policy.clone(),
        resets: resets.clone(),
    };
    let connection = zbus::connection::Builder::system()
        .serve_at(PATH, kiosk)
        .name(NAME)
        .build()
        .await?;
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
                ensure_account(current).await;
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
