//! The `LuftGuest` Windows service: reports to the service control manager,
//! tells the machines service once someone is signed in, and answers it on
//! vsock until Windows stops the service.

pub mod install;
mod memory;
mod process;
mod ready;
mod serve;
mod vsock;

use std::ffi::c_void;
use std::io;
use std::sync::atomic::{AtomicPtr, Ordering};

use luft_machines::guest::PORT;
use windows::Win32::Foundation::{ERROR_CALL_NOT_IMPLEMENTED, NO_ERROR};
use windows::Win32::System::Services::{
    RegisterServiceCtrlHandlerExW, SERVICE_ACCEPT_SESSIONCHANGE, SERVICE_ACCEPT_SHUTDOWN,
    SERVICE_ACCEPT_STOP, SERVICE_CONTROL_INTERROGATE, SERVICE_CONTROL_SESSIONCHANGE,
    SERVICE_CONTROL_SHUTDOWN, SERVICE_CONTROL_STOP, SERVICE_RUNNING, SERVICE_STATUS,
    SERVICE_STATUS_CURRENT_STATE, SERVICE_STATUS_HANDLE, SERVICE_STOPPED, SERVICE_TABLE_ENTRYW,
    SERVICE_WIN32_OWN_PROCESS, SetServiceStatus, StartServiceCtrlDispatcherW,
};
use windows::core::{PWSTR, w};

pub const NAME: windows::core::PCWSTR = w!("LuftGuest");

static STATUS: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());

fn report(state: SERVICE_STATUS_CURRENT_STATE, exit_code: u32) {
    let status = SERVICE_STATUS {
        dwServiceType: SERVICE_WIN32_OWN_PROCESS,
        dwCurrentState: state,
        dwControlsAccepted: if state == SERVICE_RUNNING {
            SERVICE_ACCEPT_STOP | SERVICE_ACCEPT_SHUTDOWN | SERVICE_ACCEPT_SESSIONCHANGE
        } else {
            0
        },
        dwWin32ExitCode: exit_code,
        ..Default::default()
    };
    let handle = SERVICE_STATUS_HANDLE(STATUS.load(Ordering::Acquire));
    // SAFETY: the handle came from RegisterServiceCtrlHandlerExW and the
    // status is a plain struct that outlives the call.
    let _ = unsafe { SetServiceStatus(handle, &status) };
}

unsafe extern "system" fn control(
    control: u32,
    _event: u32,
    _data: *mut c_void,
    _context: *mut c_void,
) -> u32 {
    match control {
        SERVICE_CONTROL_STOP | SERVICE_CONTROL_SHUTDOWN => {
            report(SERVICE_STOPPED, 0);
            std::process::exit(0);
        }
        SERVICE_CONTROL_SESSIONCHANGE => {
            ready::session_changed();
            NO_ERROR.0
        }
        SERVICE_CONTROL_INTERROGATE => NO_ERROR.0,
        _ => ERROR_CALL_NOT_IMPLEMENTED.0,
    }
}

fn serve() -> io::Result<()> {
    let listener = vsock::Listener::bind(PORT)?;
    report(SERVICE_RUNNING, 0);
    std::thread::spawn(ready::run);
    loop {
        let stream = listener.accept()?;
        std::thread::spawn(move || serve::connection(stream));
    }
}

unsafe extern "system" fn service_main(_count: u32, _arguments: *mut PWSTR) {
    // SAFETY: the name is a static wide string and the handler a function
    // that lives as long as the process.
    let Ok(handle) = (unsafe { RegisterServiceCtrlHandlerExW(NAME, Some(control), None) }) else {
        return;
    };
    STATUS.store(handle.0, Ordering::Release);
    let error = serve().unwrap_err();
    report(
        SERVICE_STOPPED,
        error.raw_os_error().map_or(1, |code| code as u32),
    );
}

/// Hands the process to the service control manager, which calls
/// `service_main` on another thread and returns once the service stopped.
pub fn run() -> io::Result<()> {
    let table = [
        SERVICE_TABLE_ENTRYW {
            lpServiceName: PWSTR(NAME.0.cast_mut()),
            lpServiceProc: Some(service_main),
        },
        SERVICE_TABLE_ENTRYW::default(),
    ];
    // SAFETY: the table ends with an empty entry and outlives the call.
    unsafe { StartServiceCtrlDispatcherW(table.as_ptr()) }.map_err(io::Error::from)
}
