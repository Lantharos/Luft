use std::rc::Rc;

use adler::{App, Topic, command};
use disks_lib::drive;
use disks_lib::formatting::{self, Format, Support};
use disks_lib::{Change, Drive};
use tokio::sync::Notify;

use super::{done, partitions, systems};

/// Every drive of the computer.
pub static DRIVES: Topic<Vec<Drive>> = Topic::new("drives");
/// The file systems that can be made here.
pub static FORMATS: Topic<Vec<Support>> = Topic::new("formats");

pub fn follow(app: &App) {
    let rearranged = Rc::new(Notify::new());
    adler::spawn(systems::find(app.clone(), rearranged.clone()));
    let formats = app.clone();
    adler::spawn(async move { formats.send(&FORMATS, &formatting::supported().await) });
    let app = app.clone();
    adler::spawn(async move {
        let told = |change: Change| {
            app.send(&DRIVES, &change.drives);
            if let Some(moves) = change.rearranged {
                app.send(&partitions::INTERRUPTED, &moves);
                rearranged.notify_one();
            }
        };
        if let Err(error) = disks_lib::watch(told).await {
            eprintln!("Can't follow the drives: {error}");
        }
    });
}

/// Measures how full the drives are again.
#[command]
pub async fn measure_drives(app: App) -> Result<(), String> {
    app.send(&DRIVES, &disks_lib::drives().await?);
    Ok(())
}

/// Erases a drive and makes one partition on it, with a table that older computers can read when
/// `older`. Gives `false` when somebody declined.
#[command]
pub async fn format_drive(
    block: String,
    size: u64,
    older: bool,
    format: Format,
) -> Result<bool, String> {
    done(formatting::format_drive(&block, size, older, &format).await)
}

/// Turns a drive off, or ejects it, so that it can be unplugged.
#[command]
pub async fn remove_drive(drive: String, block: String) -> Result<bool, String> {
    done(drive::safely_remove(&drive, &block).await)
}

#[command]
pub async fn start_selftest(drive: String, extended: bool) -> Result<bool, String> {
    done(drive::start_selftest(&drive, extended).await)
}

#[command]
pub async fn stop_selftest(drive: String) -> Result<bool, String> {
    done(drive::stop_selftest(&drive).await)
}
