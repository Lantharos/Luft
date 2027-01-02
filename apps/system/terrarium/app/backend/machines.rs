//! What can be done with the machines.

use adler::{App, command};
use luft_app::portal::{self, Filter};
use luft_i18n::{Localizer, localizer, t};
use luft_machines::client::{self, Refused};
use luft_machines::types::{Change, NewMachine};
use terrarium_lib::host::Host;

use super::screen;

static TERRARIUM: Localizer = localizer!("../system/terrarium/locales", ["terrarium"]);

const DISCS: [&str; 2] = ["*.iso", "*.img"];

/// What this computer can give a machine.
#[command]
pub async fn host() -> Host {
    Host::read().await
}

/// Lets the person choose a disc image to start a machine from.
#[command]
pub async fn choose_disc() -> Result<Option<String>, String> {
    let filter = Filter {
        name: &t!(TERRARIUM, "terrarium-disc-images"),
        patterns: DISCS.map(str::to_owned).to_vec(),
    };
    let Some(uri) = portal::open_file(&t!(TERRARIUM, "terrarium-pick-disc"), filter).await? else {
        return Ok(None);
    };
    portal::uri_path(&uri)
        .map(|path| Some(path.to_string_lossy().into_owned()))
        .ok_or_else(|| t!(TERRARIUM, "terrarium-disc-not-local"))
}

#[command]
pub async fn create_machine(machine: NewMachine) -> Result<String, Refused> {
    client::create(&machine).await
}

#[command]
pub async fn change_machine(id: String, change: Change) -> Result<(), Refused> {
    client::change(&id, &change).await
}

#[command]
pub async fn delete_machine(id: String) -> Result<(), Refused> {
    client::delete(&id).await
}

/// Makes another machine from this one.
#[command]
pub async fn fork_machine(id: String, name: String) -> Result<String, Refused> {
    client::fork(&id, &name).await
}

/// Makes a machine of your own out of one an agent made.
#[command]
pub async fn take_over(id: String) -> Result<(), Refused> {
    client::take_over(&id).await
}

/// Starts a machine, or wakes it.
#[command]
pub async fn start_machine(id: String) -> Result<(), Refused> {
    client::start(&id).await
}

/// Shuts a machine down, or turns it off right away with `force`.
#[command]
pub async fn stop_machine(id: String, force: bool) -> Result<(), Refused> {
    client::stop(&id, force).await
}

#[command]
pub async fn restart_machine(id: String) -> Result<(), Refused> {
    client::restart(&id).await
}

#[command]
pub async fn pause_machine(id: String) -> Result<(), Refused> {
    client::pause(&id).await
}

#[command]
pub async fn resume_machine(id: String) -> Result<(), Refused> {
    client::resume(&id).await
}

/// Keeps what runs in a machine, and turns it off.
#[command]
pub async fn sleep_machine(id: String) -> Result<(), Refused> {
    client::sleep(&id).await
}

#[command]
pub async fn take_snapshot(id: String, name: String) -> Result<String, Refused> {
    client::snapshot(&id, &name).await
}

#[command]
pub async fn restore_snapshot(id: String, snapshot: String) -> Result<(), Refused> {
    client::restore(&id, &snapshot).await
}

/// Makes another machine from a snapshot of this one.
#[command]
pub async fn fork_snapshot(id: String, snapshot: String, name: String) -> Result<String, Refused> {
    client::fork_snapshot(&id, &snapshot, &name).await
}

#[command]
pub async fn delete_snapshot(id: String, snapshot: String) -> Result<(), Refused> {
    client::delete_snapshot(&id, &snapshot).await
}

/// Types the password of the machine's account where its system asks for it.
#[command]
pub async fn type_password(app: App, id: String) -> Result<(), Refused> {
    if let Some(account) = client::machine(&id).await?.account {
        client::type_text(&id, &account.password).await?;
        screen::hold(&app);
    }
    Ok(())
}
