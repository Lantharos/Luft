//! Copied text both ways: Windows says when its clipboard changes, and text
//! copied on the desktop is put on it.

use std::cell::RefCell;
use std::time::Duration;

use luft_machines::seamless::FromGuest;
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{
    AddClipboardFormatListener, CloseClipboard, EmptyClipboard, GetClipboardData,
    GetClipboardOwner, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalUnlock};
use windows::Win32::System::Ole::CF_UNICODETEXT;

use super::say;

const OPEN_TRIES: u32 = 10;
const OPEN_EVERY: Duration = Duration::from_millis(10);

thread_local! {
    static LAST: RefCell<String> = const { RefCell::new(String::new()) };
}

/// Another app can hold the clipboard open for a moment.
fn open(owner: HWND) -> bool {
    (0..OPEN_TRIES).any(|_| {
        // SAFETY: opening the clipboard for a window of this thread.
        let opened = unsafe { OpenClipboard(Some(owner)) }.is_ok();
        if !opened {
            std::thread::sleep(OPEN_EVERY);
        }
        opened
    })
}

pub fn listen(owner: HWND) {
    // SAFETY: the window belongs to this thread and lives as long as it.
    let _ = unsafe { AddClipboardFormatListener(owner) };
}

fn text(owner: HWND) -> Option<String> {
    if !open(owner) {
        return None;
    }
    // SAFETY: the clipboard is open; the data is a NUL-terminated wide
    // string locked while it's read.
    let text = unsafe {
        GetClipboardData(u32::from(CF_UNICODETEXT.0))
            .ok()
            .and_then(|data| {
                let memory = HGLOBAL(data.0);
                let at = GlobalLock(memory).cast::<u16>();
                if at.is_null() {
                    return None;
                }
                let length = (0..).take_while(|offset| *at.add(*offset) != 0).count();
                let text = String::from_utf16_lossy(std::slice::from_raw_parts(at, length));
                let _ = GlobalUnlock(memory);
                Some(text)
            })
    };
    // SAFETY: closing the clipboard this thread opened.
    let _ = unsafe { CloseClipboard() };
    text
}

/// Windows' clipboard changed: tells the desktop, unless the text came from it.
pub fn changed(owner: HWND) {
    // SAFETY: a plain query.
    if unsafe { GetClipboardOwner() }.is_ok_and(|current| current == owner) {
        return;
    }
    let Some(text) = text(owner) else {
        return;
    };
    if LAST.replace(text.clone()) != text {
        say(&FromGuest::Clipboard { text });
    }
}

pub fn set(owner: HWND, text: String) {
    if LAST.with_borrow(|last| *last == text) || !open(owner) {
        return;
    }
    let wide: Vec<u16> = text.encode_utf16().chain([0]).collect();
    // SAFETY: the clipboard is open; the memory is as large as the string
    // copied into it and belongs to the clipboard once set.
    unsafe {
        let _ = EmptyClipboard();
        if let Ok(memory) = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2) {
            let at = GlobalLock(memory).cast::<u16>();
            std::ptr::copy_nonoverlapping(wide.as_ptr(), at, wide.len());
            let _ = GlobalUnlock(memory);
            let _ = SetClipboardData(u32::from(CF_UNICODETEXT.0), Some(HANDLE(memory.0)));
        }
        let _ = CloseClipboard();
    }
    LAST.set(text);
}
