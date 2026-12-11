//! Installing the agent as the `LuftGuest` service, which first-logon setup
//! does once after Windows installed itself.

use std::io;
use std::path::PathBuf;

use windows::Win32::Foundation::ERROR_SERVICE_EXISTS;
use windows::Win32::System::Services::{
    ChangeServiceConfig2W, CloseServiceHandle, CreateServiceW, OpenSCManagerW, OpenServiceW,
    SC_ACTION, SC_ACTION_RESTART, SC_HANDLE, SC_MANAGER_ALL_ACCESS, SERVICE_ALL_ACCESS,
    SERVICE_AUTO_START, SERVICE_CONFIG_DESCRIPTION, SERVICE_CONFIG_FAILURE_ACTIONS,
    SERVICE_DESCRIPTIONW, SERVICE_ERROR_NORMAL, SERVICE_FAILURE_ACTIONSW,
    SERVICE_WIN32_OWN_PROCESS, StartServiceW,
};
use windows::core::{HSTRING, PCWSTR, PWSTR, w};

use super::NAME;

const RESTART_AFTER_MS: u32 = 5000;
const FORGET_FAILURES_AFTER_S: u32 = 86_400;

fn installed_at() -> io::Result<PathBuf> {
    let programs = std::env::var_os("ProgramFiles")
        .ok_or_else(|| io::Error::other("ProgramFiles isn't set"))?;
    Ok(PathBuf::from(programs)
        .join("Luft")
        .join("luft-guest-windows.exe"))
}

struct Handle(SC_HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: the handle came from the service control manager.
        let _ = unsafe { CloseServiceHandle(self.0) };
    }
}

fn service(manager: &Handle, program: &std::path::Path) -> io::Result<Handle> {
    let command = HSTRING::from(format!("\"{}\" service", program.display()));
    // SAFETY: every string outlives the call; the dependency list ends in
    // two NULs as the API wants.
    let created = unsafe {
        CreateServiceW(
            manager.0,
            NAME,
            w!("Luft guest agent"),
            SERVICE_ALL_ACCESS,
            SERVICE_WIN32_OWN_PROCESS,
            SERVICE_AUTO_START,
            SERVICE_ERROR_NORMAL,
            &command,
            PCWSTR::null(),
            None,
            w!("VirtioSocketWSP\0"),
            PCWSTR::null(),
            PCWSTR::null(),
        )
    };
    match created {
        Ok(handle) => Ok(Handle(handle)),
        Err(error) if error.code() == ERROR_SERVICE_EXISTS.to_hresult() => {
            // SAFETY: the name is a static wide string.
            Ok(Handle(unsafe {
                OpenServiceW(manager.0, NAME, SERVICE_ALL_ACCESS)
            }?))
        }
        Err(error) => Err(error.into()),
    }
}

fn describe(service: &Handle) -> io::Result<()> {
    let mut description = HSTRING::from("Lets the computer running this virtual machine run commands, move files and open apps in it").to_vec();
    description.push(0);
    let mut restart = [SC_ACTION {
        Type: SC_ACTION_RESTART,
        Delay: RESTART_AFTER_MS,
    }; 3];
    let failures = SERVICE_FAILURE_ACTIONSW {
        dwResetPeriod: FORGET_FAILURES_AFTER_S,
        cActions: restart.len() as u32,
        lpsaActions: restart.as_mut_ptr(),
        ..Default::default()
    };
    let described = SERVICE_DESCRIPTIONW {
        lpDescription: PWSTR(description.as_mut_ptr()),
    };
    // SAFETY: both structs and what they point at outlive the calls.
    unsafe {
        ChangeServiceConfig2W(
            service.0,
            SERVICE_CONFIG_DESCRIPTION,
            Some((&raw const described).cast()),
        )?;
        ChangeServiceConfig2W(
            service.0,
            SERVICE_CONFIG_FAILURE_ACTIONS,
            Some((&raw const failures).cast()),
        )?;
    }
    Ok(())
}

pub fn install() -> io::Result<()> {
    let program = installed_at()?;
    std::fs::create_dir_all(program.parent().expect("the program is in a folder"))?;
    std::fs::copy(std::env::current_exe()?, &program)?;
    // SAFETY: the manager handle is closed when dropped.
    let manager =
        Handle(unsafe { OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_ALL_ACCESS) }?);
    let service = service(&manager, &program)?;
    describe(&service)?;
    // SAFETY: the service handle is open and the service takes no arguments.
    unsafe { StartServiceW(service.0, None) }.map_err(io::Error::from)
}
