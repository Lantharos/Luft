//! What both the window watcher and seamless windows ask about a window:
//! whether it shows, where it is, its title and the app it belongs to.

use std::collections::HashMap;

use windows::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HWND, RECT};
use windows::Win32::Graphics::Dwm::{
    DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute,
};
use windows::Win32::Storage::EnhancedStorage::PKEY_AppUserModel_ID;
use windows::Win32::Storage::Packaging::Appx::GetApplicationUserModelId;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
use windows::Win32::System::Threading::{
    OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::Win32::UI::Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow};
use windows::Win32::UI::WindowsAndMessaging::{
    GA_ROOT, GetAncestor, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
};
use windows::core::PWSTR;

pub fn id(window: HWND) -> u64 {
    window.0 as u64
}

pub fn handle(id: u64) -> HWND {
    HWND(id as *mut _)
}

/// Whether a window is a visible top-level window DWM shows.
pub fn visible_root(window: HWND) -> bool {
    let mut cloaked = 0u32;
    // SAFETY: plain queries about a window handle; the cloaked flag is a u32
    // as DWM writes it.
    unsafe {
        IsWindowVisible(window).as_bool()
            && GetAncestor(window, GA_ROOT) == window
            && DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut cloaked).cast(), 4).is_ok()
            && cloaked == 0
    }
}

/// The window's visible frame on the screen, without its invisible borders.
pub fn bounds(window: HWND) -> Option<RECT> {
    let mut bounds = RECT::default();
    // SAFETY: the rectangle matches the size the call is given.
    unsafe {
        DwmGetWindowAttribute(
            window,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&raw mut bounds).cast(),
            size_of::<RECT>() as u32,
        )
        .ok()?;
    }
    (bounds.right > bounds.left && bounds.bottom > bounds.top).then_some(bounds)
}

pub fn title(window: HWND) -> String {
    let mut title = [0u16; 512];
    // SAFETY: the buffer's length is what the call is given.
    let length = unsafe { GetWindowTextW(window, &mut title) };
    String::from_utf16_lossy(&title[..length as usize])
}

fn process(window: HWND) -> u32 {
    let mut process = 0;
    // SAFETY: a plain query about a window handle.
    unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    process
}

/// The app a window says it belongs to, else the packaged app whose
/// process drew it, else the Start menu app whose program drew it.
pub fn app(window: HWND, programs: &HashMap<String, String>) -> Option<String> {
    declared_app(window)
        .or_else(|| packaged_app(window))
        .or_else(|| program(window).and_then(|path| programs.get(&path).cloned()))
}

fn packaged_app(window: HWND) -> Option<String> {
    let mut name = [0u16; 256];
    let mut length = name.len() as u32;
    // SAFETY: the process handle is closed here and the name buffer is as long as `length` says.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process(window)).ok()?;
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

/// The program that drew the window, as a lowercase path.
fn program(window: HWND) -> Option<String> {
    let mut path = [0u16; 1024];
    let mut length = path.len() as u32;
    // SAFETY: the process handle is closed here and the buffer is as long as `length` says.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process(window)).ok()?;
        let found = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(path.as_mut_ptr()),
            &mut length,
        );
        let _ = CloseHandle(handle);
        found.ok()?;
    }
    Some(String::from_utf16_lossy(&path[..length as usize]).to_lowercase())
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
