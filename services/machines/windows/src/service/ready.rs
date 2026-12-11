//! Telling the machines service the machine is ready: once someone is signed
//! in, the agent opens the virtio port QEMU watches and keeps it open.

use std::sync::{Condvar, Mutex};

use luft_machines::guest::READY_PORT;
use windows::Win32::Foundation::GENERIC_WRITE;
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_MODE, OPEN_EXISTING,
};
use windows::core::HSTRING;

use super::process::User;

static CHANGES: (Mutex<u64>, Condvar) = (Mutex::new(0), Condvar::new());

pub fn session_changed() {
    *CHANGES.0.lock().unwrap() += 1;
    CHANGES.1.notify_all();
}

fn open_port() {
    let path = HSTRING::from(format!(r"\\.\Global\{READY_PORT}"));
    // SAFETY: the path outlives the call; the handle stays open for as long
    // as the agent runs, which is what keeps the port open.
    let _ = unsafe {
        CreateFileW(
            &path,
            GENERIC_WRITE.0,
            FILE_SHARE_MODE(0),
            None,
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            None,
        )
    };
}

/// Waits, without polling, until someone signs in, then opens the port.
pub fn run() {
    let mut seen = *CHANGES.0.lock().unwrap();
    while User::signed_in().is_err() {
        let changes = CHANGES.0.lock().unwrap();
        seen = *CHANGES
            .1
            .wait_while(changes, |changes| *changes == seen)
            .unwrap();
    }
    open_port();
}
