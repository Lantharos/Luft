use adler::{App, command};
use disks_lib::formatting::{self, Format};
use disks_lib::permission::unless_declined;
use disks_lib::{mounting, volume};

use super::done;

/// Mounts a partition and gives its folder, or nothing when somebody declined.
#[command]
pub async fn mount(block: String) -> Result<Option<String>, String> {
    unless_declined(mounting::mount(&block).await)
}

#[command]
pub async fn unmount(block: String) -> Result<bool, String> {
    done(mounting::unmount(&block).await)
}

/// Opens a folder in the app the person uses for it.
#[command]
pub fn open_folder(app: App, path: String) {
    app.open(path);
}

#[command]
pub async fn rename_volume(block: String, label: String) -> Result<bool, String> {
    done(mounting::set_label(&block, &label).await)
}

/// Mounts a partition at `directory` whenever the computer starts, or stops doing so without one.
#[command]
pub async fn mount_at_startup(
    block: String,
    directory: Option<String>,
    read_only: bool,
) -> Result<bool, String> {
    done(mounting::set_startup(&block, directory.as_deref(), read_only).await)
}

/// Whether the file system is undamaged, or nothing when somebody declined.
#[command]
pub async fn check_volume(block: String) -> Result<Option<bool>, String> {
    unless_declined(volume::check(&block).await)
}

#[command]
pub async fn repair_volume(block: String) -> Result<bool, String> {
    done(volume::repair(&block).await)
}

#[command]
pub async fn format_volume(block: String, format: Format) -> Result<bool, String> {
    done(formatting::format_volume(&block, &format).await)
}

#[command]
pub async fn delete_partition(block: String) -> Result<bool, String> {
    done(volume::delete(&block).await)
}
