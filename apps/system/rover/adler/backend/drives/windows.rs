use std::cell::RefCell;

use adler::{App, State, Topic, command};
use async_channel::Sender;
use gio::{VolumeMonitor, prelude::*};
use luft_i18n::t;
use rover_lib::WindowsDrive;

use crate::apps::rover::L10N;

/// The drives of Windows that aren't open.
pub static WINDOWS: Topic<[WindowsDrive]> = Topic::new("windows");

pub struct Windows {
    drives: RefCell<Vec<WindowsDrive>>,
    changed: Sender<()>,
}

/// Follows the drives of Windows for as long as the window is there.
pub fn watch(app: &App, monitor: &VolumeMonitor) {
    let (changed, changes) = async_channel::bounded(1);
    let signal = changed.clone();
    let volume = move |_: &VolumeMonitor, volume: &gio::Volume| {
        if volume
            .identifier(gio::VOLUME_IDENTIFIER_KIND_UNIX_DEVICE)
            .is_some()
        {
            let _ = signal.try_send(());
        }
    };
    monitor.connect_volume_added(volume.clone());
    monitor.connect_volume_removed(volume);
    let signal = changed.clone();
    let mount = move |_: &VolumeMonitor, mount: &gio::Mount| {
        if mount.root().is_native() {
            let _ = signal.try_send(());
        }
    };
    monitor.connect_mount_added(mount.clone());
    monitor.connect_mount_removed(mount);

    let windows = app.manage(Windows {
        drives: RefCell::default(),
        changed,
    });
    let app = app.clone();
    adler::spawn(async move {
        let drives = rover_lib::closed_windows().await;
        app.send(&WINDOWS, &drives);
        windows.drives.replace(drives);
        while changes.recv().await.is_ok() {
            let drives = rover_lib::closed_windows().await;
            if *windows.drives.borrow() != drives {
                app.send(&WINDOWS, &drives);
                windows.drives.replace(drives);
            }
        }
    });
}

/// Opens a drive of Windows, and gives the path of its folder.
#[command]
pub async fn open_windows(
    windows: State<Windows>,
    device: String,
    read_only: bool,
) -> Result<String, String> {
    let known = windows
        .drives
        .borrow()
        .iter()
        .any(|drive| drive.device == device && drive.hibernated == read_only);
    if !known {
        return Err(t!(L10N, "rover-drives-not-drive"));
    }
    let opened = rover_lib::open_windows(&device, read_only).await;
    let _ = windows.changed.try_send(());
    opened
}
