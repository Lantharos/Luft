//! Which windows become windows on the desktop, which are menus and
//! tooltips of others, and every change to them, from the shell's window
//! events. Each shown window is kept wholly on the machine's screen, so
//! every point of it can take pointer input.

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

use luft_machines::seamless::{FromGuest, Surface};
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::UI::Accessibility::HWINEVENTHOOK;
use windows::Win32::UI::WindowsAndMessaging::{
    CHILDID_SELF, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, EVENT_SYSTEM_FOREGROUND, EnumWindows,
    GW_OWNER, GWL_EXSTYLE, GWL_STYLE, GetClassNameW, GetForegroundWindow, GetSystemMetrics,
    GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic, OBJID_CURSOR,
    OBJID_WINDOW, SM_CXSCREEN, SM_CYSCREEN, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOSIZE,
    SWP_NOZORDER, SetWindowPos, WS_CAPTION, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT, WS_POPUP,
};
use windows::core::BOOL;

use super::{capture, cursor, say};
use crate::session::window::{self, id};

/// The shell's own windows, which stay hidden.
const SHELL: &[&str] = &[
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "Progman",
    "WorkerW",
    "SysShadow",
    "NotifyIconOverflowWindow",
    "TopLevelWindowForOverflowXamlIsland",
    "XamlExplorerHostIslandWindow",
    "Windows.UI.Core.CoreWindow",
];

struct Known {
    surface: Surface,
    thread: u32,
    process: u32,
}

static SURFACES: LazyLock<Mutex<HashMap<u64, Surface>>> = LazyLock::new(Mutex::default);

thread_local! {
    static KNOWN: RefCell<HashMap<u64, Known>> = RefCell::new(HashMap::new());
    static ORDER: RefCell<Vec<u64>> = const { RefCell::new(Vec::new()) };
    static PROGRAMS: RefCell<HashMap<String, String>> = RefCell::new(HashMap::new());
}

/// A shown window as last described, for placing pointer input.
pub fn surface(id: u64) -> Option<Surface> {
    SURFACES.lock().unwrap().get(&id).cloned()
}

pub fn screen() -> (u32, u32) {
    // SAFETY: plain metrics queries.
    unsafe {
        (
            GetSystemMetrics(SM_CXSCREEN) as u32,
            GetSystemMetrics(SM_CYSCREEN) as u32,
        )
    }
}

fn class(window: HWND) -> String {
    let mut name = [0u16; 128];
    // SAFETY: the buffer's length is what the call is given.
    let length = unsafe { GetClassNameW(window, &mut name) };
    String::from_utf16_lossy(&name[..length.max(0) as usize])
}

fn threads(window: HWND) -> (u32, u32) {
    let mut process = 0;
    // SAFETY: a plain query about a window handle.
    let thread = unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    (thread, process)
}

/// `None` for windows that stay hidden, else whether it's a popup.
fn kind(window: HWND) -> Option<bool> {
    if !window::visible_root(window) || SHELL.contains(&class(window).as_str()) {
        return None;
    }
    // SAFETY: plain queries about a window handle.
    let (style, extended) = unsafe {
        (
            GetWindowLongPtrW(window, GWL_STYLE) as u32,
            GetWindowLongPtrW(window, GWL_EXSTYLE) as u32,
        )
    };
    let ghost = WS_EX_TRANSPARENT.0 | WS_EX_NOACTIVATE.0;
    if extended & ghost == ghost {
        return None;
    }
    Some(style & WS_POPUP.0 != 0 && style & WS_CAPTION.0 != WS_CAPTION.0)
}

fn known(id: u64) -> bool {
    KNOWN.with_borrow(|known| known.contains_key(&id))
}

/// The window a popup opened from: its owner, else the newest popup of the
/// same thread (a menu's submenu), else the app's window in front.
fn popup_parent(window: HWND, thread: u32, process: u32) -> Option<u64> {
    let newest_popup = ORDER.with_borrow(|order| {
        KNOWN.with_borrow(|known| {
            order.iter().rev().copied().find(|other| {
                known
                    .get(other)
                    .is_some_and(|other| other.surface.popup && other.thread == thread)
            })
        })
    });
    // SAFETY: a plain query.
    let front = id(unsafe { GetForegroundWindow() });
    let same_app = |other: u64| {
        KNOWN.with_borrow(|known| {
            known
                .get(&other)
                .is_some_and(|other| other.process == process)
        })
    };
    newest_popup
        .or_else(|| (known(front) && same_app(front)).then_some(front))
        .or_else(|| {
            ORDER.with_borrow(|order| {
                order
                    .iter()
                    .rev()
                    .copied()
                    .find(|other| *other != id(window) && same_app(*other))
            })
        })
}

fn describe(window: HWND, previous: Option<&Surface>) -> Option<Known> {
    let popup = kind(window)?;
    let title = window::title(window);
    if !popup && title.is_empty() {
        return None;
    }
    let (thread, process) = threads(window);
    // SAFETY: plain queries about window handles.
    let (owner, minimized) =
        unsafe { (GetWindow(window, GW_OWNER).ok(), IsIconic(window).as_bool()) };
    let owner = owner.map(id).filter(|owner| known(*owner));
    let parent = match previous {
        Some(previous) => previous.parent,
        None if popup => owner.or_else(|| popup_parent(window, thread, process)),
        None => owner,
    };
    let bounds = match (minimized, previous) {
        (true, Some(previous)) => RECT {
            left: previous.x,
            top: previous.y,
            right: previous.x + previous.width as i32,
            bottom: previous.y + previous.height as i32,
        },
        _ => window::bounds(window)?,
    };
    let app = match parent.filter(|_| popup) {
        Some(parent) => KNOWN.with_borrow(|known| known.get(&parent)?.surface.app.clone()),
        None => PROGRAMS.with_borrow(|programs| window::app(window, programs)),
    };
    Some(Known {
        surface: Surface {
            id: id(window),
            parent,
            popup: popup && parent.is_some(),
            app,
            title,
            x: bounds.left,
            y: bounds.top,
            width: (bounds.right - bounds.left) as u32,
            height: (bounds.bottom - bounds.top) as u32,
            minimized,
        },
        thread,
        process,
    })
}

/// Moves a window that sticks out of the screen back onto it.
fn keep_on_screen(window: HWND, surface: &Surface) {
    if surface.popup || surface.minimized {
        return;
    }
    let (width, height) = screen();
    let x = surface.x.min(width as i32 - surface.width as i32).max(0);
    let y = surface.y.min(height as i32 - surface.height as i32).max(0);
    if (x, y) == (surface.x, surface.y) {
        return;
    }
    let mut outer = RECT::default();
    // SAFETY: plain calls on a window handle with a rectangle to fill.
    unsafe {
        if GetWindowRect(window, &mut outer).is_ok() {
            let _ = SetWindowPos(
                window,
                None,
                x - (surface.x - outer.left),
                y - (surface.y - outer.top),
                0,
                0,
                SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
        }
    }
}

fn remember(known: Known) {
    let id = known.surface.id;
    SURFACES.lock().unwrap().insert(id, known.surface.clone());
    KNOWN.with_borrow_mut(|all| all.insert(id, known));
}

fn appeared(window: HWND) {
    let Some(described) = describe(window, None) else {
        return;
    };
    let surface = described.surface.clone();
    remember(described);
    ORDER.with_borrow_mut(|order| order.push(surface.id));
    keep_on_screen(window, &surface);
    capture::show(surface.id);
    say(&FromGuest::Shown { window: surface });
}

fn went(id: u64) {
    KNOWN.with_borrow_mut(|known| known.remove(&id));
    SURFACES.lock().unwrap().remove(&id);
    ORDER.with_borrow_mut(|order| order.retain(|other| *other != id));
    capture::hide(id);
    say(&FromGuest::Hidden { id });
}

fn changed(window: HWND) {
    let previous =
        KNOWN.with_borrow(|known| known.get(&id(window)).map(|known| known.surface.clone()));
    let Some(described) = describe(window, previous.as_ref()) else {
        return;
    };
    if previous.as_ref() == Some(&described.surface) {
        return;
    }
    let surface = described.surface.clone();
    remember(described);
    keep_on_screen(window, &surface);
    say(&FromGuest::Changed { window: surface });
}

pub unsafe extern "system" fn event(
    _hook: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    child: i32,
    _thread: u32,
    _time: u32,
) {
    if object == OBJID_CURSOR.0 {
        cursor::changed();
        return;
    }
    if object != OBJID_WINDOW.0 || child != CHILDID_SELF as i32 || window.is_invalid() {
        return;
    }
    let was = known(id(window));
    let gone = event == EVENT_OBJECT_HIDE || event == EVENT_OBJECT_DESTROY;
    match (was, !gone && kind(window).is_some()) {
        (false, true) => appeared(window),
        (true, false) => went(id(window)),
        (true, true) if event == EVENT_SYSTEM_FOREGROUND => {
            say(&FromGuest::Focused { id: id(window) });
        }
        (true, true) => changed(window),
        (false, false) => {}
    }
}

/// Describes the windows already open, the ones behind first so dialogs
/// come after the windows they're for.
pub fn start(programs: HashMap<String, String>) {
    PROGRAMS.set(programs);
    unsafe extern "system" fn each(window: HWND, found: LPARAM) -> BOOL {
        // SAFETY: found points at the Vec passed to EnumWindows below.
        unsafe { &mut *(found.0 as *mut Vec<HWND>) }.push(window);
        true.into()
    }
    let mut stacked: Vec<HWND> = Vec::new();
    // SAFETY: the callback only runs during the call, while stacked lives.
    let _ = unsafe { EnumWindows(Some(each), LPARAM((&raw mut stacked) as isize)) };
    for window in stacked.into_iter().rev() {
        if kind(window).is_some() {
            appeared(window);
        }
    }
    // SAFETY: a plain query.
    let front = unsafe { GetForegroundWindow() };
    if known(id(front)) {
        say(&FromGuest::Focused { id: id(front) });
    }
}
