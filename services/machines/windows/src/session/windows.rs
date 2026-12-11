//! The windows on the desktop and every change to them, for showing a
//! machine's apps as windows of their own on the computer running it. The
//! shell's window events arrive on this thread's message loop.

use std::cell::RefCell;
use std::collections::HashSet;
use std::io;

use luft_machines::guest::{Window, WindowEvent};
use windows::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{
    DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute,
};
use windows::Win32::Storage::EnhancedStorage::PKEY_AppUserModel_ID;
use windows::Win32::Storage::Packaging::Appx::GetApplicationUserModelId;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook};
use windows::Win32::UI::Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow};
use windows::Win32::UI::WindowsAndMessaging::{
    CHILDID_SELF, DispatchMessageW, EVENT_OBJECT_CLOAKED, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE,
    EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE, EVENT_OBJECT_UNCLOAKED,
    EVENT_SYSTEM_FOREGROUND, EnumWindows, GA_ROOT, GWL_EXSTYLE, GetAncestor, GetMessageW,
    GetWindowLongPtrW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, MSG,
    OBJID_WINDOW, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WS_EX_TOOLWINDOW,
};
use windows::core::{BOOL, PWSTR};

use super::{com, say};

thread_local! {
    static SHOWN: RefCell<HashSet<u64>> = RefCell::new(HashSet::new());
}

fn id(window: HWND) -> u64 {
    window.0 as u64
}

/// Whether a window is one a person would see as an app's window.
fn shown(window: HWND) -> bool {
    let mut cloaked = 0u32;
    // SAFETY: plain queries about a window handle; the cloaked flag is a u32
    // as DWM writes it.
    unsafe {
        IsWindowVisible(window).as_bool()
            && GetAncestor(window, GA_ROOT) == window
            && GetWindowLongPtrW(window, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 == 0
            && DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut cloaked).cast(), 4).is_ok()
            && cloaked == 0
    }
}

/// The app a window says it belongs to, or else the packaged app whose
/// process drew it.
fn app(window: HWND) -> Option<String> {
    declared_app(window).or_else(|| packaged_app(window))
}

fn packaged_app(window: HWND) -> Option<String> {
    let mut process = 0;
    let mut name = [0u16; 256];
    let mut length = name.len() as u32;
    // SAFETY: the process handle is closed here and the name buffer is as long as `length` says.
    unsafe {
        GetWindowThreadProcessId(window, Some(&mut process));
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process).ok()?;
        let found = GetApplicationUserModelId(handle, &mut length, Some(PWSTR(name.as_mut_ptr())));
        let _ = CloseHandle(handle);
        if found != ERROR_SUCCESS {
            return None;
        }
    }
    Some(String::from_utf16_lossy(
        &name[..length.saturating_sub(1) as usize],
    ))
}

fn declared_app(window: HWND) -> Option<String> {
    // SAFETY: the property store and the string it allocates are released here.
    unsafe {
        let store: IPropertyStore = SHGetPropertyStoreForWindow(window).ok()?;
        let value = store.GetValue(&PKEY_AppUserModel_ID).ok()?;
        let text = PropVariantToStringAlloc(&value).ok()?;
        let app = text.to_string().ok();
        CoTaskMemFree(Some(text.0.cast()));
        app.filter(|app| !app.is_empty())
    }
}

fn describe(window: HWND) -> Option<Window> {
    let mut bounds = RECT::default();
    let mut title = [0u16; 512];
    // SAFETY: the rectangle and buffer match the sizes the calls are given.
    unsafe {
        DwmGetWindowAttribute(
            window,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&raw mut bounds).cast(),
            size_of::<RECT>() as u32,
        )
        .ok()?;
        let length = GetWindowTextW(window, &mut title);
        let width = u32::try_from(bounds.right - bounds.left)
            .ok()
            .filter(|width| *width > 0)?;
        let height = u32::try_from(bounds.bottom - bounds.top)
            .ok()
            .filter(|height| *height > 0)?;
        Some(Window {
            id: id(window),
            app: app(window),
            title: String::from_utf16_lossy(&title[..length as usize]),
            x: bounds.left,
            y: bounds.top,
            width,
            height,
        })
    }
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
            if let Some(described) = describe(window) {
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
            if let Some(described) = describe(window) {
                tell(&WindowEvent::Changed { window: described });
            }
        }
        (false, false) => {}
    }
}

pub fn watch() -> io::Result<()> {
    com()?;
    for window in stacking().into_iter().rev() {
        if let Some(described) = describe(window) {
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
