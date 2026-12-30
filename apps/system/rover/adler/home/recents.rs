use std::cell::Cell;
use std::rc::Rc;
use std::time::Duration;

use gio::prelude::*;
use gio::{Cancellable, File, FileMonitor, FileMonitorFlags, glib};

use super::{Entry, Sender, entries};

/// As many as a wide window has room for.
const SHOWN: usize = 12;

fn read(folder: &File, out: &Sender) {
    let recent: Vec<Entry> = entries(folder)
        .unwrap_or_default()
        .into_iter()
        .filter(|entry| !entry.directory && !entry.hidden && !entry.locked)
        .take(SHOWN)
        .collect();
    out.send("rover.recents", &recent);
}

/// Sends the files used last, and again whenever they change, for as long as
/// a home page shows them.
pub(super) fn worker(out: Sender) -> impl FnMut(&str) {
    let mut monitor: Option<FileMonitor> = None;
    move |json| {
        if let Some(old) = monitor.take() {
            old.cancel();
        }
        if json != "true" {
            return;
        }
        let folder = File::for_uri("recent:///");
        read(&folder, &out);
        let Ok(changes) = folder.monitor_directory(FileMonitorFlags::NONE, Cancellable::NONE)
        else {
            return;
        };
        let out = out.clone();
        let queued = Rc::new(Cell::new(false));
        changes.connect_changed(move |monitor, _, _, _| {
            if queued.replace(true) {
                return;
            }
            let (monitor, folder, out, queued) =
                (monitor.clone(), folder.clone(), out.clone(), queued.clone());
            glib::MainContext::ref_thread_default().spawn_local(async move {
                glib::timeout_future(Duration::from_millis(150)).await;
                queued.set(false);
                if !monitor.is_cancelled() {
                    read(&folder, &out);
                }
            });
        });
        monitor = Some(changes);
    }
}
