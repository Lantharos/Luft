use std::collections::HashMap;
use std::fs::{self, File, Permissions};
use std::io::ErrorKind;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use luft_dbus::idle::Idle;
use zbus::Connection;
use zbus::fdo::DBusProxy;
use zbus::names::{BusName, UniqueName};

use super::error::Error;

/// Where Luft's polkit rule for drives looks up who may change them. polkit can't read the rest
/// of `/run`.
const FOLDER: &str = "/run/polkit-1/luft-drives";

/// The processes that were allowed to change drives, and how many of their connections to the bus
/// that was for.
#[derive(Clone)]
pub struct Allowed(Arc<Mutex<HashMap<u32, usize>>>);

struct Permission {
    allowed: Allowed,
    process: u32,
}

impl Allowed {
    /// Starts with nobody allowed, whoever was before.
    pub fn nobody() -> Self {
        if let Err(error) = fs::remove_dir_all(FOLDER)
            && error.kind() != ErrorKind::NotFound
        {
            eprintln!("Couldn't take back who may change drives: {error}");
        }
        Self(Arc::default())
    }

    fn allow(&self, process: u32) -> std::io::Result<Permission> {
        let mut allowed = self.0.lock().expect("allowed lock");
        fs::create_dir_all(FOLDER)?;
        fs::set_permissions(FOLDER, Permissions::from_mode(0o755))?;
        File::create(marker(process))?;
        *allowed.entry(process).or_default() += 1;
        Ok(Permission {
            allowed: self.clone(),
            process,
        })
    }

    /// Whether the process behind `caller` may change drives already.
    pub async fn includes(&self, connection: &Connection, caller: &UniqueName<'_>) -> bool {
        let Ok(bus) = DBusProxy::new(connection).await else {
            return false;
        };
        let process = bus
            .get_connection_unix_process_id(BusName::from(caller.clone()))
            .await;
        process.is_ok_and(|process| {
            let allowed = self.0.lock().expect("allowed lock");
            allowed.contains_key(&process)
        })
    }

    /// Lets the process behind `caller` change drives until `caller` leaves the bus.
    pub async fn while_connected(
        &self,
        connection: &Connection,
        caller: UniqueName<'_>,
        idle: Arc<Idle>,
    ) -> Result<(), Error> {
        let bus = DBusProxy::new(connection).await?;
        let mut gone = bus
            .receive_name_owner_changed_with_args(&[(0, caller.as_str()), (2, "")])
            .await?;
        let process = bus
            .get_connection_unix_process_id(BusName::from(caller))
            .await?;
        let permission = self.allow(process).map_err(anyhow::Error::from)?;
        tokio::spawn(async move {
            let _activity = idle.hold();
            gone.next().await;
            drop(permission);
        });
        Ok(())
    }
}

impl Drop for Permission {
    fn drop(&mut self) {
        let mut allowed = self.allowed.0.lock().expect("allowed lock");
        let Some(connections) = allowed.get_mut(&self.process) else {
            return;
        };
        *connections -= 1;
        if *connections == 0 {
            allowed.remove(&self.process);
            if let Err(error) = fs::remove_file(marker(self.process)) {
                eprintln!("Couldn't take back who may change drives: {error}");
            }
        }
    }
}

fn marker(process: u32) -> PathBuf {
    Path::new(FOLDER).join(process.to_string())
}
