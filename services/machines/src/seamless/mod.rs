//! Seamless windows: while a Windows machine with the setting on runs and
//! its guest agent answers, the user's systemd runs `luft-seamless` for it,
//! which shows each of its windows as a window of the desktop. Its apps
//! stay in the app launcher while the setting is on.

mod launchers;

use std::sync::Arc;

use luft_machines::types::Kind;

use crate::guest;
use crate::hub::Hub;
use crate::systemd::ManagerProxy;
use launchers::Launchers;

fn unit(id: &str) -> String {
    format!("luft-seamless@{id}.service")
}

fn launchers(hub: &Hub) -> Launchers {
    Launchers::new(&hub.paths.data_home())
}

/// Starts or stops a machine's helper and refreshes its launcher entries
/// to match whether it runs, answers and has the setting on.
pub async fn sync(hub: &Arc<Hub>, id: &str) {
    let Ok(config) = hub.config(id) else {
        return;
    };
    if config.kind != Kind::Windows {
        return;
    }
    let run = hub.run(id).ok().flatten().filter(|run| *run.ready.borrow());
    let Ok(systemd) = ManagerProxy::new(&hub.bus).await else {
        return;
    };
    match run {
        Some(run) if config.seamless => {
            if let Err(error) = systemd.start_unit(&unit(id), "replace").await {
                eprintln!("{id}'s windows can't open on the desktop: {error}");
            }
            match guest::apps(&run).await {
                Ok(apps) => {
                    if let Err(error) = launchers(hub).refresh(id, &config.name, &apps) {
                        eprintln!("{id}'s apps couldn't be added to the launcher: {error:#}");
                    }
                }
                Err(error) => eprintln!("{id}'s apps couldn't be listed: {error:#}"),
            }
        }
        _ => {
            let _ = systemd.stop_unit(&unit(id), "replace").await;
            if !config.seamless {
                launchers(hub).remove(id);
            }
        }
    }
}

/// Takes a deleted machine's apps out of the launcher.
pub fn forget(hub: &Hub, id: &str) {
    launchers(hub).remove(id);
}
