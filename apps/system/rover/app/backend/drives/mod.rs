pub mod devices;
pub mod windows;

use adler::{App, State, Topic, command};
use gio::{File, MountOperation, MountUnmountFlags, VolumeMonitor, prelude::*};

use devices::block_device;

/// Whether Disks is there to look after drives.
pub static DISKS_INSTALLED: Topic<bool> = Topic::new("disks-installed").from_setup();

/// What a window shows drives for.
#[derive(Clone, Copy, PartialEq)]
pub enum Window {
    Browser,
    Preview,
    Picker,
}

/// The drives of this computer, which their signals come from for as long as this lives.
pub struct Drives(VolumeMonitor);

pub fn watch(app: &App, window: Window) {
    let monitor = VolumeMonitor::get();
    let announce = {
        let app = app.clone();
        move |monitor: &VolumeMonitor| devices::announce(monitor, &app, window)
    };
    let on_mount = || {
        let announce = announce.clone();
        move |monitor: &VolumeMonitor, _: &gio::Mount| announce(monitor)
    };
    let on_volume = || {
        let announce = announce.clone();
        move |monitor: &VolumeMonitor, _: &gio::Volume| announce(monitor)
    };
    monitor.connect_mount_added(on_mount());
    monitor.connect_mount_changed(on_mount());
    monitor.connect_mount_removed(on_mount());
    monitor.connect_volume_added(on_volume());
    monitor.connect_volume_removed(on_volume());
    announce(&monitor);
    if !super::preview() {
        windows::watch(app, &monitor);
    }
    app.manage(Drives(monitor));
}

/// Ejects, unmounts or disconnects what has this address, whichever it can.
#[command]
pub async fn detach(drives: State<Drives>, uri: String) -> Result<(), String> {
    let mount = drives
        .0
        .mounts()
        .into_iter()
        .find(|mount| mount.root().uri() == uri);
    let Some(mount) = mount.filter(|_| !super::preview()) else {
        return Ok(());
    };
    let flags = MountUnmountFlags::NONE;
    let prompt = MountOperation::NONE;
    if mount.can_eject() {
        mount.eject_with_operation_future(flags, prompt).await
    } else if let Some(drive) = mount
        .drive()
        .filter(|drive| drive.is_removable() && drive.can_stop())
    {
        drive.stop_future(flags, prompt).await
    } else {
        mount.unmount_with_operation_future(flags, prompt).await
    }
    .map_err(|error| error.message().to_owned())
}

/// Shows a drive in Disks.
#[command]
pub async fn manage_drive(app: App, drives: State<Drives>, uri: String) -> Result<(), String> {
    let known = uri == "file:///"
        || drives.0.mounts().iter().any(|mount| {
            let root = mount.root();
            root.is_native() && root.uri() == uri && block_device(mount)
        });
    let path = File::for_uri(&uri).path().filter(|_| known);
    let Some(path) = path.as_deref().and_then(|path| path.to_str()) else {
        return Ok(());
    };
    rover_lib::manage_drive(path, app.activation_token().await.as_deref())
}

/// How many bytes of the drive a file is on are used, free and there in all.
#[command]
pub async fn usage(uri: String) -> Option<[u64; 3]> {
    adler::blocking(move || rover_lib::drive_usage(File::for_uri(&uri).path()?.to_str()?)).await
}

/// Shows in Disks what takes up the room in a folder.
#[command]
pub async fn explore_space(app: App, uri: String) -> Result<(), String> {
    let Some(path) = super::apps::local(&uri) else {
        return Ok(());
    };
    rover_lib::explore_space(&path, app.activation_token().await.as_deref())
}
