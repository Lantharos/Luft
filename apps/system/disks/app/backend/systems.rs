use std::rc::Rc;

use adler::{App, Channel, Topic, command};
use disks_lib::Outcome;
use disks_lib::permission::unless_declined;
use disks_lib::plan::MoveProgress;
use disks_lib::systems::{self, Gift, Given, Removed, Step, System};
use tokio::sync::Notify;

use super::done;

/// The other systems on this computer.
pub static SYSTEMS: Topic<Vec<System>> = Topic::new("systems");

/// Looks for other systems each time partitions come, go or get another size.
pub async fn find(app: App, rearranged: Rc<Notify>) {
    loop {
        rearranged.notified().await;
        match systems::find().await {
            Ok(found) => app.send(&SYSTEMS, &found),
            Err(error) => eprintln!("Can't look for other systems: {error}"),
        }
    }
}

/// Removes another system, and gives its space to Luft where that’s next to it.
#[command]
pub async fn remove_system(id: String, progress: Channel<Step>) -> Result<Option<Removed>, String> {
    unless_declined(systems::remove(&id, |step| progress.send(step)).await)
}

/// Lets Luft take the free space after it.
#[command]
pub async fn grow_luft(unlock: String) -> Result<Option<Outcome<u64>>, String> {
    unless_declined(systems::grow(&unlock).await)
}

/// What has to happen before Luft can take the free space at `offset`.
#[command]
pub async fn preview_gift(offset: u64) -> Result<Gift, String> {
    systems::preview(offset).await
}

/// Gives the free space at `offset` to Luft, and moves a partition that’s in the way.
#[command]
pub async fn give_to_luft(
    offset: u64,
    progress: Channel<MoveProgress>,
) -> Result<Option<Given>, String> {
    unless_declined(systems::give(offset, move |now| progress.send(now)).await)
}

/// Gives the space that Meet Luft took back to the partition it’s from.
#[command]
pub async fn give_back(block: String, size: u64) -> Result<bool, String> {
    done(systems::give_back(&block, size).await)
}
