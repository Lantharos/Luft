//! Seamless windows: each window of the person signed in becomes a window
//! on the desktop of the computer running the machine. Runs in their
//! session as `luft-guest-windows session seamless`, reading what the
//! desktop asks on standard input and saying what changed on standard
//! output. Pointer and keyboard input go straight in from the reading
//! thread; everything that touches windows runs on the thread that gets the
//! shell's window events.

mod capture;
mod clipboard;
mod cursor;
mod graphics;
mod input;
mod memory;
mod scale;
mod tracker;

use std::io::{self, BufRead};
use std::sync::{Mutex, OnceLock};

use luft_machines::seamless::{FromGuest, FromHost};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::Com::{COINIT_MULTITHREADED, CoInitializeEx};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Accessibility::SetWinEventHook;
use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetProcessDpiAwarenessContext,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, EVENT_OBJECT_CLOAKED, EVENT_OBJECT_DESTROY,
    EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE,
    EVENT_OBJECT_UNCLOAKED, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND,
    EVENT_SYSTEM_MINIMIZESTART, GetMessageW, HWND_MESSAGE, MSG, PostThreadMessageW, RegisterClassW,
    WINDOW_EX_STYLE, WINDOW_STYLE, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_APP,
    WM_CLIPBOARDUPDATE, WNDCLASSW,
};
use windows::core::w;

use super::{apps, com};
use graphics::Graphics;
use memory::Memory;

pub enum Task {
    Host(FromHost),
    Start(u64),
    Stop(u64),
}

static TASKS: Mutex<Vec<Task>> = Mutex::new(Vec::new());
static MAIN: OnceLock<u32> = OnceLock::new();

/// Hands work to the thread that gets the shell's window events.
pub fn post(task: Task) {
    TASKS.lock().unwrap().push(task);
    if let Some(main) = MAIN.get() {
        // SAFETY: posting a message to a thread of this process.
        let _ = unsafe { PostThreadMessageW(*main, WM_APP, WPARAM(0), LPARAM(0)) };
    }
}

/// Says something to the helper, and ends once it hung up.
pub fn say(message: &FromGuest) {
    if super::say(message).is_err() {
        std::process::exit(0);
    }
}

fn screen() {
    let (width, height) = tracker::screen();
    say(&FromGuest::Screen {
        width,
        height,
        scale: scale::current(),
    });
}

fn complain(done: io::Result<()>) {
    if let Err(error) = done {
        eprintln!("{error}");
    }
}

fn read() {
    // SAFETY: called once at the start of the reading thread.
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else {
            break;
        };
        let Ok(message) = serde_json::from_str::<FromHost>(&line) else {
            continue;
        };
        match message {
            FromHost::Pointer { id, x, y } => input::pointer(id, x, y),
            FromHost::Button { button, pressed } => input::button(button, pressed),
            FromHost::Scroll {
                vertical,
                horizontal,
            } => input::scroll(vertical, horizontal),
            FromHost::Key {
                scancode,
                extended,
                pressed,
            } => input::key(scancode, extended, pressed),
            FromHost::Point { id, x, y, serial } => input::point(id, x, y, serial),
            FromHost::Want { id } => complain(capture::want(id)),
            FromHost::Release { id, offset } => complain(capture::release(id, offset)),
            other => post(Task::Host(other)),
        }
    }
    std::process::exit(0);
}

fn run_task(task: Task, owner: HWND) {
    match task {
        Task::Start(id) => capture::start(id),
        Task::Stop(id) => capture::stop(id),
        Task::Host(FromHost::Resize { id, width, height }) => input::resize(id, width, height),
        Task::Host(FromHost::Close { id }) => input::close(id),
        Task::Host(FromHost::Focus { id }) => input::focus(id),
        Task::Host(FromHost::Blur) => input::blur(),
        Task::Host(FromHost::Scale { percent }) => {
            scale::set(percent);
            screen();
        }
        Task::Host(FromHost::Clipboard { text }) => clipboard::set(owner, text),
        Task::Host(_) => {}
    }
}

unsafe extern "system" fn owner_events(
    window: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if message == WM_CLIPBOARDUPDATE {
        clipboard::changed(window);
        return LRESULT(0);
    }
    // SAFETY: what Windows does with messages this window leaves.
    unsafe { DefWindowProcW(window, message, wparam, lparam) }
}

/// A window that never shows, for owning the clipboard and hearing about it.
fn owner() -> io::Result<HWND> {
    // SAFETY: the class and window are made once and live as long as the process.
    unsafe {
        let instance = GetModuleHandleW(None)?;
        let class = WNDCLASSW {
            lpfnWndProc: Some(owner_events),
            hInstance: instance.into(),
            lpszClassName: w!("LuftSeamless"),
            ..Default::default()
        };
        RegisterClassW(&class);
        Ok(CreateWindowExW(
            WINDOW_EX_STYLE(0),
            w!("LuftSeamless"),
            None,
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(instance.into()),
            None,
        )?)
    }
}

pub fn run() -> io::Result<()> {
    com()?;
    // SAFETY: called before any window is made; every coordinate is then in
    // the screen's own pixels.
    unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)? };
    capture::share(Graphics::new()?, Memory::open()?);
    // SAFETY: a plain query.
    let _ = MAIN.set(unsafe { GetCurrentThreadId() });
    let owner = owner()?;
    clipboard::listen(owner);
    screen();
    tracker::start(apps::programs()?);
    // SAFETY: the hooks call back on this thread while it pumps messages,
    // and stay until the process exits.
    unsafe {
        for (first, last) in [
            (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
            (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
            (EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE),
            (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE),
            (EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED),
        ] {
            SetWinEventHook(
                first,
                last,
                None,
                Some(tracker::event),
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            );
        }
    }
    std::thread::spawn(read);
    let mut message = MSG::default();
    // SAFETY: the usual message loop of this thread.
    while unsafe { GetMessageW(&mut message, None, 0, 0) }.as_bool() {
        if message.message == WM_APP && message.hwnd.is_invalid() {
            let tasks = std::mem::take(&mut *TASKS.lock().unwrap());
            for task in tasks {
                run_task(task, owner);
            }
        } else {
            // SAFETY: dispatching a message this loop got.
            unsafe { DispatchMessageW(&message) };
        }
    }
    Ok(())
}
