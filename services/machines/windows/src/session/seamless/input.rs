//! Pointer and keyboard input from the desktop, sent into exactly the window
//! it's for, and what the desktop asks of windows: their size, focus and
//! closing, and what is under a point of them.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use luft_machines::seamless::{Area, Button, Edge, FromGuest};
use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT, WPARAM};
use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY,
    KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE, MOUSE_EVENT_FLAGS, MOUSEEVENTF_ABSOLUTE,
    MOUSEEVENTF_HWHEEL, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN,
    MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP,
    MOUSEEVENTF_VIRTUALDESK, MOUSEEVENTF_WHEEL, MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, MOUSEINPUT,
    SendInput,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GA_ROOT, GetAncestor, GetForegroundWindow, GetShellWindow, GetWindowRect,
    GetWindowThreadProcessId, HTBOTTOM, HTBOTTOMLEFT, HTBOTTOMRIGHT, HTCAPTION, HTCLOSE, HTLEFT,
    HTMAXBUTTON, HTMINBUTTON, HTRIGHT, HTTOP, HTTOPLEFT, HTTOPRIGHT, HWND_TOP, IsHungAppWindow,
    IsIconic, PostMessageW, SC_CLOSE, SMTO_ABORTIFHUNG, SW_RESTORE, SWP_ASYNCWINDOWPOS,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SendMessageTimeoutW, SetForegroundWindow,
    SetWindowPos, ShowWindowAsync, WM_NCHITTEST, WM_NULL, WM_SYSCOMMAND, WindowFromPoint, XBUTTON1,
    XBUTTON2,
};

use super::say;
use super::tracker::{self, screen};
use crate::session::window::{handle, id};

const HIT_TEST_WITHIN_MS: u32 = 100;
const ANSWERS_WITHIN_MS: u32 = 100;
const MODIFIERS: [u16; 4] = [0x1D, 0x2A, 0x36, 0x38];
const MODIFIER_SETTLES_IN: Duration = Duration::from_millis(10);

struct Pressed {
    at: Instant,
    modifier: bool,
}

static LAST_KEY: Mutex<Option<Pressed>> = Mutex::new(None);
/// Whether the pointer is over the window the desktop last put it on. While
/// it couldn't go there, presses would land in whatever is under it instead.
static ARRIVED: AtomicBool = AtomicBool::new(false);
static HELD: Mutex<Vec<Button>> = Mutex::new(Vec::new());

fn send(inputs: &[INPUT]) {
    // SAFETY: the inputs are complete structs of the size given.
    unsafe { SendInput(inputs, size_of::<INPUT>() as i32) };
}

fn mouse(flags: MOUSE_EVENT_FLAGS, dx: i32, dy: i32, data: i32) -> INPUT {
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx,
                dy,
                mouseData: data as u32,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

/// A point on the screen of a window's pixel, when the window is shown.
fn on_screen(id: u64, x: f64, y: f64) -> Option<POINT> {
    let surface = tracker::surface(id)?;
    Some(POINT {
        x: surface.x + x.round() as i32,
        y: surface.y + y.round() as i32,
    })
}

/// Whether a window's app still takes messages.
fn answers(window: HWND) -> bool {
    // SAFETY: an empty message with no result to fill.
    let answered = unsafe {
        SendMessageTimeoutW(
            window,
            WM_NULL,
            WPARAM(0),
            LPARAM(0),
            SMTO_ABORTIFHUNG,
            ANSWERS_WITHIN_MS,
            None,
        )
    };
    answered.0 != 0
}

/// Puts a window above the others at a point without activating it, so the
/// pointer reaches it there though another window covers it on the machine.
/// Returns whether the pointer can go there.
fn uncover(window: HWND, point: POINT) -> bool {
    // SAFETY: plain calls on window handles.
    unsafe {
        let under = GetAncestor(WindowFromPoint(point), GA_ROOT);
        if under != window && tracker::surface(id(under)).is_none_or(|surface| !surface.popup) {
            if !answers(window) {
                return false;
            }
            let _ = SetWindowPos(
                window,
                Some(HWND_TOP),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
    true
}

pub fn pointer(id: u64, x: f64, y: f64) {
    let point = on_screen(id, x, y).filter(|point| uncover(handle(id), *point));
    ARRIVED.store(point.is_some(), Ordering::Relaxed);
    let Some(point) = point else {
        return;
    };
    let (width, height) = screen();
    let scale = |at: i32, size: u32| (at.clamp(0, size as i32 - 1) * 65535) / (size as i32 - 1);
    send(&[mouse(
        MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
        scale(point.x, width),
        scale(point.y, height),
        0,
    )]);
}

/// Whether a press or release goes to Windows: a press only where the
/// pointer arrived, a release only after its press.
fn goes_through(button: Button, pressed: bool) -> bool {
    let mut held = HELD.lock().unwrap();
    let before = held.len();
    held.retain(|other| *other != button);
    if !pressed {
        return held.len() < before;
    }
    let arrived = ARRIVED.load(Ordering::Relaxed);
    if arrived {
        held.push(button);
    }
    arrived
}

pub fn button(button: Button, pressed: bool) {
    if !goes_through(button, pressed) {
        return;
    }
    let (down, up, data) = match button {
        Button::Left => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, 0),
        Button::Middle => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, 0),
        Button::Right => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, 0),
        Button::Back => (MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, XBUTTON1),
        Button::Forward => (MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, XBUTTON2),
    };
    send(&[mouse(
        if pressed { down } else { up },
        0,
        0,
        i32::from(data),
    )]);
}

pub fn scroll(vertical: i32, horizontal: i32) {
    if !ARRIVED.load(Ordering::Relaxed) {
        return;
    }
    if vertical != 0 {
        send(&[mouse(MOUSEEVENTF_WHEEL, 0, 0, vertical)]);
    }
    if horizontal != 0 {
        send(&[mouse(MOUSEEVENTF_HWHEEL, 0, 0, horizontal)]);
    }
}

/// Windows apps read the modifiers' state a while after a key arrives, so
/// keys right next to a modifier change are spaced until it has settled.
fn settle_modifiers(scancode: u16) {
    let modifier = MODIFIERS.contains(&scancode);
    let mut last = LAST_KEY.lock().unwrap();
    if let Some(pressed) = last.as_ref()
        && (modifier || pressed.modifier)
    {
        thread::sleep(MODIFIER_SETTLES_IN.saturating_sub(pressed.at.elapsed()));
    }
    *last = Some(Pressed {
        at: Instant::now(),
        modifier,
    });
}

pub fn key(scancode: u16, extended: bool, pressed: bool) {
    settle_modifiers(scancode);
    let mut flags = KEYEVENTF_SCANCODE;
    if extended {
        flags |= KEYEVENTF_EXTENDEDKEY;
    }
    if !pressed {
        flags |= KEYEVENTF_KEYUP;
    }
    send(&[INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: Default::default(),
                wScan: scancode,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }]);
}

fn area(hit: u32) -> Area {
    match hit {
        HTCAPTION => Area::TitleBar,
        HTMINBUTTON => Area::Minimize,
        HTMAXBUTTON => Area::Maximize,
        HTCLOSE => Area::Close,
        HTLEFT => Area::Edge { edge: Edge::Left },
        HTRIGHT => Area::Edge { edge: Edge::Right },
        HTTOP => Area::Edge { edge: Edge::Top },
        HTBOTTOM => Area::Edge { edge: Edge::Bottom },
        HTTOPLEFT => Area::Edge {
            edge: Edge::TopLeft,
        },
        HTTOPRIGHT => Area::Edge {
            edge: Edge::TopRight,
        },
        HTBOTTOMLEFT => Area::Edge {
            edge: Edge::BottomLeft,
        },
        HTBOTTOMRIGHT => Area::Edge {
            edge: Edge::BottomRight,
        },
        _ => Area::Content,
    }
}

/// Asks the window what is under a point, the way Windows asks it before a press.
pub fn point(id: u64, x: f64, y: f64, serial: u32) {
    let hit = on_screen(id, x, y).map_or(0, |point| {
        let mut answer = 0usize;
        let position = (point.x as u16 as u32) | ((point.y as u16 as u32) << 16);
        // SAFETY: a message the window answers synchronously, with a result to fill.
        unsafe {
            SendMessageTimeoutW(
                handle(id),
                WM_NCHITTEST,
                WPARAM(0),
                LPARAM(position as isize),
                SMTO_ABORTIFHUNG,
                HIT_TEST_WITHIN_MS,
                Some(&mut answer),
            );
        }
        answer as u32
    });
    say(&FromGuest::Area {
        id,
        serial,
        area: area(hit),
    });
}

pub fn resize(id: u64, width: u32, height: u32) {
    let Some(surface) = tracker::surface(id) else {
        return;
    };
    let window = handle(id);
    let mut outer = RECT::default();
    // SAFETY: plain calls on a window handle with a rectangle to fill.
    unsafe {
        if GetWindowRect(window, &mut outer).is_err() {
            return;
        }
        let extra_width = (outer.right - outer.left) - surface.width as i32;
        let extra_height = (outer.bottom - outer.top) - surface.height as i32;
        let (screen_width, screen_height) = screen();
        let width = width.min(screen_width) as i32;
        let height = height.min(screen_height) as i32;
        let x = surface.x.min(screen_width as i32 - width).max(0);
        let y = surface.y.min(screen_height as i32 - height).max(0);
        let _ = SetWindowPos(
            window,
            None,
            x - (surface.x - outer.left),
            y - (surface.y - outer.top),
            width + extra_width,
            height + extra_height,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
        );
    }
}

pub fn close(id: u64) {
    // SAFETY: posting a message to a window handle.
    let _ = unsafe {
        PostMessageW(
            Some(handle(id)),
            WM_SYSCOMMAND,
            WPARAM(SC_CLOSE as usize),
            LPARAM(0),
        )
    };
}

/// Brings a window to the front of the machine's desktop. Windows only lets
/// the app in front do that, so this thread borrows its input for the call.
fn bring_forward(window: HWND) {
    // SAFETY: plain calls on window handles and thread ids; the input is
    // detached again right after.
    unsafe {
        let front = GetForegroundWindow();
        if front == window {
            return;
        }
        let theirs = GetWindowThreadProcessId(front, None);
        let ours = GetCurrentThreadId();
        let attached = theirs != 0
            && !IsHungAppWindow(front).as_bool()
            && AttachThreadInput(ours, theirs, true).as_bool();
        let _ = SetForegroundWindow(window);
        if attached {
            let _ = AttachThreadInput(ours, theirs, false);
        }
    }
}

pub fn focus(id: u64) {
    let window = handle(id);
    // SAFETY: plain calls on a window handle.
    unsafe {
        if IsIconic(window).as_bool() {
            let _ = ShowWindowAsync(window, SW_RESTORE);
        }
    }
    bring_forward(window);
}

/// Hands the keyboard to the desktop behind every window, so menus close
/// and windows look inactive while another app has the keyboard.
pub fn blur() {
    // SAFETY: a plain query.
    let desktop = unsafe { GetShellWindow() };
    if !desktop.is_invalid() {
        bring_forward(desktop);
    }
}
