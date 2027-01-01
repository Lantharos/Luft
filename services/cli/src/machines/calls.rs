use std::fs::{self, OpenOptions, Permissions};
use std::os::fd::AsFd;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use luft_machines::client::{self, Refused};
use luft_machines::types::{Action, Machine};

use crate::changes::review;
use crate::failure::{Exit, Failure, Outcome};

pub fn failure(refused: Refused) -> Failure {
    let exit = match refused.kind.as_deref() {
        Some("Gone" | "Invalid") => Exit::Invalid,
        Some("NotNow" | "Unsupported") => Exit::Unavailable,
        Some("NeedsReview") => Exit::Declined,
        None if refused.message.contains("ServiceUnknown") => Exit::Unavailable,
        _ => Exit::Failed,
    };
    Failure::new(exit, refused.message)
}

/// The id of a machine named by its id or its name.
pub async fn resolve(machine: &str) -> Outcome<String> {
    let machines = client::machines().await.map_err(failure)?;
    if let Some(found) = machines.iter().find(|found| found.id == machine) {
        return Ok(found.id.clone());
    }
    let named: Vec<_> = machines
        .iter()
        .filter(|found| found.name.eq_ignore_ascii_case(machine))
        .collect();
    match named.as_slice() {
        [found] => Ok(found.id.clone()),
        [] => Err(Failure::invalid(format!(
            "There's no machine called {machine}."
        ))),
        _ => Err(Failure::invalid(format!(
            "More than one machine is called {machine}; use its id from luft machines list."
        ))),
    }
}

/// The id of a machine's snapshot named by its id or its name.
pub async fn resolve_snapshot(id: &str, snapshot: &str) -> Outcome<String> {
    let machine = client::machine(id).await.map_err(failure)?;
    machine
        .snapshots
        .iter()
        .find(|kept| kept.id == snapshot || kept.name == snapshot)
        .map(|kept| kept.id.clone())
        .ok_or_else(|| {
            Failure::invalid(format!(
                "{} has no snapshot called {snapshot}.",
                machine.name
            ))
        })
}

/// Copies a machine into a new one, as it is now or as it was in a snapshot.
pub async fn fork(id: &str, snapshot: Option<&str>, name: &str) -> Outcome<Machine> {
    let copy = match snapshot {
        Some(snapshot) => {
            let snapshot = resolve_snapshot(id, snapshot).await?;
            reviewed(id, Action::Copy, "", || {
                client::fork_snapshot(id, &snapshot, name)
            })
            .await?
        }
        None => reviewed(id, Action::Copy, "", || client::fork(id, name)).await?,
    };
    client::machine(&copy).await.map_err(failure)
}

/// Makes a call, and when it touches one of your machines, asks you on the
/// screen first and makes it again once you approve.
pub async fn reviewed<T, F, Fut>(id: &str, action: Action, detail: &str, call: F) -> Outcome<T>
where
    F: Fn() -> Fut,
    Fut: Future<Output = Result<T, Refused>>,
{
    match call().await {
        Err(refused) if refused.needs_review() => {
            if !review::ask_machine(id, action.name(), detail).await? {
                return Err(Failure::new(
                    Exit::Declined,
                    "The person at the screen declined.",
                ));
            }
            call().await.map_err(failure)
        }
        answered => answered.map_err(failure),
    }
}

/// Copies a file out of a machine, replacing `to` only once it arrived
/// whole. Pipes and devices are written to as they are.
pub async fn copy_out(id: &str, from: &str, to: &str) -> Outcome {
    let existing = fs::metadata(to).ok();
    if existing.as_ref().is_some_and(|found| !found.is_file()) {
        let target = OpenOptions::new().write(true).open(to)?;
        return reviewed(id, Action::Read, from, || {
            client::copy_out(id, from, target.as_fd())
        })
        .await;
    }
    let target = match existing {
        Some(_) => fs::canonicalize(to)?,
        None => PathBuf::from(to),
    };
    let folder = target
        .parent()
        .filter(|folder| !folder.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let partial = tempfile::Builder::new()
        .permissions(Permissions::from_mode(0o666))
        .tempfile_in(folder)?;
    if let Some(found) = existing {
        partial.as_file().set_permissions(found.permissions())?;
    }
    reviewed(id, Action::Read, from, || {
        client::copy_out(id, from, partial.as_file().as_fd())
    })
    .await?;
    partial.persist(&target).map_err(|refused| refused.error)?;
    Ok(())
}
