//! The windows on the desktop and every change to them, for showing a
//! machine's apps as windows of their own on the computer running it. The
//! shell's window events arrive on this thread's message loop.

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::io;

use luft_machines::guest::{Window, WindowEvent};
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook};
use windows::Win32::UI::WindowsAndMessaging::{
    CHILDID_SELF, DispatchMessageW, EVENT_OBJECT_CLOAKED, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE,
    EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE, EVENT_OBJECT_UNCLOAKED,
    EVENT_SYSTEM_FOREGROUND, EnumWindows, GWL_EXSTYLE, GetMessageW, GetWindowLongPtrW, MSG,
    OBJID_WINDOW, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WS_EX_TOOLWINDOW,
};
use windows::core::BOOL;

use super::window::{self, id};
use super::{apps, com, say};

thread_local! {
    static SHOWN: RefCell<HashSet<u64>> = RefCell::new(HashSet::new());
    static PROGRAMS: RefCell<HashMap<String, String>> = RefCell::new(HashMap::new());
}

fn described(window: HWND) -> Option<Window> {
    PROGRAMS.with_borrow(|programs| describe(window, programs))
}

/// Whether a window is one a person would see as an app's window.
fn shown(window: HWND) -> bool {
    // SAFETY: a plain query about a window handle.
    let style = unsafe { GetWindowLongPtrW(window, GWL_EXSTYLE) } as u32;
    window::visible_root(window) && style & WS_EX_TOOLWINDOW.0 == 0
}

fn describe(window: HWND, programs: &HashMap<String, String>) -> Option<Window> {
    let bounds = window::bounds(window)?;
    Some(Window {
        id: id(window),
        app: window::app(window, programs),
        title: window::title(window),
        x: bounds.left,
        y: bounds.top,
        width: (bounds.right - bounds.left) as u32,
        height: (bounds.bottom - bounds.top) as u32,
    })
}

fn stacking() -> Vec<HWND> {
    unsafe extern "system" fn each(window: HWND, found: LPARAM) -> BOOL {
        // SAFETY: found points at the Vec passed to EnumWindows below.
        let found = unsafe { &mut *(found.0 as *mut Vec<HWND>) };
        if shown(window) {
            found.push(window);
        }
        true.into()
    }
    let mut found: Vec<HWND> = Vec::new();
    // SAFETY: the callback only runs during the call, while found lives.
    let _ = unsafe { EnumWindows(Some(each), LPARAM((&raw mut found) as isize)) };
    found
}

fn tell(event: &WindowEvent) {
    if say(event).is_err() {
        std::process::exit(0);
    }
}

fn restack() {
    tell(&WindowEvent::Stacking {
        ids: stacking().into_iter().map(id).collect(),
    });
}

unsafe extern "system" fn changed(
    _hook: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    child: i32,
    _thread: u32,
    _time: u32,
) {
    if object != OBJID_WINDOW.0 || child != CHILDID_SELF as i32 || window.is_invalid() {
        return;
    }
    let known = SHOWN.with_borrow(|shown| shown.contains(&id(window)));
    let visible = event != EVENT_OBJECT_HIDE && event != EVENT_OBJECT_DESTROY && shown(window);
    match (known, visible) {
        (false, true) => {
            if let Some(described) = described(window) {
                SHOWN.with_borrow_mut(|shown| shown.insert(described.id));
                tell(&WindowEvent::Shown { window: described });
                restack();
            }
        }
        (true, false) => {
            SHOWN.with_borrow_mut(|shown| shown.remove(&id(window)));
            tell(&WindowEvent::Hidden { id: id(window) });
        }
        (true, true) if event == EVENT_SYSTEM_FOREGROUND => {
            tell(&WindowEvent::Focused { id: id(window) });
            restack();
        }
        (true, true) => {
            if let Some(described) = described(window) {
                tell(&WindowEvent::Changed { window: described });
            }
        }
        (false, false) => {}
    }
}

pub fn watch() -> io::Result<()> {
    com()?;
    PROGRAMS.set(apps::programs()?);
    for window in stacking().into_iter().rev() {
        if let Some(described) = described(window) {
            SHOWN.with_borrow_mut(|shown| shown.insert(described.id));
            tell(&WindowEvent::Shown { window: described });
        }
    }
    restack();
    // SAFETY: the hooks call back on this thread while it pumps messages,
    // and stay until the process exits.
    unsafe {
        for (first, last) in [
            (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
            (EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE),
            (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE),
            (EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED),
        ] {
            SetWinEventHook(
                first,
                last,
                None,
                Some(changed),
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            );
        }
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).as_bool() {
            DispatchMessageW(&message);
        }
    }
    Ok(())
}
