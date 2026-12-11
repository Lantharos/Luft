//! Starting programs for the machines service, as the system or as the
//! person signed in on the screen, with their standard streams piped back.
//! Each program runs in a job, so stopping it stops what it started too.

use std::ffi::c_void;
use std::fs::File;
use std::io;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};

use windows::Win32::Foundation::{
    HANDLE, HANDLE_FLAG_INHERIT, SetHandleInformation, WAIT_OBJECT_0,
};
use windows::Win32::Security::SECURITY_ATTRIBUTES;
use windows::Win32::System::Environment::{CreateEnvironmentBlock, DestroyEnvironmentBlock};
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, TerminateJobObject,
};
use windows::Win32::System::Pipes::CreatePipe;
use windows::Win32::System::RemoteDesktop::{
    WTS_CURRENT_SERVER_HANDLE, WTSFreeMemory, WTSGetActiveConsoleSessionId,
    WTSQuerySessionInformationW, WTSQueryUserToken, WTSUserName,
};
use windows::Win32::System::Threading::{
    CREATE_NO_WINDOW, CREATE_SUSPENDED, CREATE_UNICODE_ENVIRONMENT, CreateProcessAsUserW,
    CreateProcessW, DeleteProcThreadAttributeList, EXTENDED_STARTUPINFO_PRESENT,
    GetExitCodeProcess, INFINITE, InitializeProcThreadAttributeList, LPPROC_THREAD_ATTRIBUTE_LIST,
    PROC_THREAD_ATTRIBUTE_HANDLE_LIST, PROCESS_INFORMATION, ResumeThread, STARTF_USESTDHANDLES,
    STARTUPINFOEXW, UpdateProcThreadAttribute, WaitForSingleObject,
};
use windows::Win32::UI::Shell::GetUserProfileDirectoryW;
use windows::core::{PCWSTR, PWSTR};

use crate::line::command_line;

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

fn owned(handle: HANDLE) -> OwnedHandle {
    // SAFETY: every handle passed here was just created and has no other owner.
    unsafe { OwnedHandle::from_raw_handle(handle.0) }
}

fn raw(handle: &impl AsRawHandle) -> HANDLE {
    HANDLE(handle.as_raw_handle())
}

/// The person signed in on the screen: their token and account name.
pub struct User {
    token: OwnedHandle,
    pub name: String,
}

impl User {
    pub fn signed_in() -> io::Result<Self> {
        // SAFETY: plain WTS calls; the token and the name's buffer are
        // owned or freed here.
        unsafe {
            let session = WTSGetActiveConsoleSessionId();
            let mut token = HANDLE::default();
            WTSQueryUserToken(session, &mut token)
                .map_err(|_| io::Error::other("Nobody is signed in to Windows"))?;
            let token = owned(token);
            let mut buffer = PWSTR::null();
            let mut length = 0;
            WTSQuerySessionInformationW(
                Some(WTS_CURRENT_SERVER_HANDLE),
                session,
                WTSUserName,
                &mut buffer,
                &mut length,
            )?;
            let name = buffer.to_string().unwrap_or_default();
            WTSFreeMemory(buffer.0.cast());
            Ok(Self { token, name })
        }
    }

    fn environment(&self) -> io::Result<Vec<(String, String)>> {
        let mut block: *mut c_void = std::ptr::null_mut();
        // SAFETY: the block CreateEnvironmentBlock returns is a list of
        // NUL-terminated wide strings ending in an empty one, destroyed below.
        unsafe {
            CreateEnvironmentBlock(&mut block, Some(raw(&self.token)), false)?;
            let mut variables = Vec::new();
            let mut at = block.cast::<u16>();
            loop {
                let length = (0..).take_while(|offset| *at.add(*offset) != 0).count();
                if length == 0 {
                    break;
                }
                let entry = String::from_utf16_lossy(std::slice::from_raw_parts(at, length));
                if let Some((name, value)) =
                    entry.split_once('=').filter(|(name, _)| !name.is_empty())
                {
                    variables.push((name.to_owned(), value.to_owned()));
                }
                at = at.add(length + 1);
            }
            DestroyEnvironmentBlock(block)?;
            Ok(variables)
        }
    }

    fn profile(&self) -> io::Result<String> {
        let mut buffer = [0u16; 260];
        let mut length = buffer.len() as u32;
        // SAFETY: the buffer and its length match.
        unsafe {
            GetUserProfileDirectoryW(
                raw(&self.token),
                Some(PWSTR(buffer.as_mut_ptr())),
                &mut length,
            )?;
        }
        Ok(String::from_utf16_lossy(
            &buffer[..length.saturating_sub(1) as usize],
        ))
    }
}

/// A running program: its process, the job it runs in, and its streams.
pub struct Child {
    process: OwnedHandle,
    job: OwnedHandle,
    pub stdin: File,
    pub stdout: File,
    pub stderr: File,
}

impl Child {
    pub fn wait(&self) -> io::Result<i32> {
        let mut code = 0;
        // SAFETY: the process handle stays open as long as self.
        unsafe {
            if WaitForSingleObject(raw(&self.process), INFINITE) != WAIT_OBJECT_0 {
                return Err(io::Error::last_os_error());
            }
            GetExitCodeProcess(raw(&self.process), &mut code)?;
        }
        Ok(code as i32)
    }

    pub fn stopper(&self) -> io::Result<Stopper> {
        Ok(Stopper(self.job.try_clone()?))
    }
}

/// Stops a program and everything it started, from another thread.
pub struct Stopper(OwnedHandle);

impl Stopper {
    pub fn stop(&self) {
        // SAFETY: the job handle stays open as long as self.
        let _ = unsafe { TerminateJobObject(raw(&self.0), 1) };
    }
}

fn pipe() -> io::Result<(OwnedHandle, OwnedHandle)> {
    let inherit = SECURITY_ATTRIBUTES {
        nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
        bInheritHandle: true.into(),
        ..Default::default()
    };
    let (mut read, mut write) = (HANDLE::default(), HANDLE::default());
    // SAFETY: both handles are written by CreatePipe and owned right after.
    unsafe { CreatePipe(&mut read, &mut write, Some(&inherit), 0)? };
    Ok((owned(read), owned(write)))
}

fn not_inherited(handle: &OwnedHandle) -> io::Result<()> {
    // SAFETY: the handle is open.
    unsafe { SetHandleInformation(raw(handle), HANDLE_FLAG_INHERIT.0, Default::default()) }
        .map_err(io::Error::from)
}

fn block(variables: &[(String, String)]) -> Vec<u16> {
    let mut sorted = variables.to_vec();
    sorted.sort_by_key(|(name, _)| name.to_uppercase());
    let mut block: Vec<u16> = sorted
        .iter()
        .flat_map(|(name, value)| {
            format!("{name}={value}")
                .encode_utf16()
                .chain([0])
                .collect::<Vec<_>>()
        })
        .collect();
    block.push(0);
    block
}

fn merged(mut base: Vec<(String, String)>, extra: &[(String, String)]) -> Vec<(String, String)> {
    for (name, value) in extra {
        base.retain(|(existing, _)| !existing.eq_ignore_ascii_case(name));
        base.push((name.clone(), value.clone()));
    }
    base
}

/// Holds a list with just the handles a new process may inherit, so pipes
/// other connections make at the same time don't leak into it.
struct Inheriting {
    buffer: Vec<u8>,
    handles: [HANDLE; 3],
}

impl Inheriting {
    fn new(handles: [HANDLE; 3]) -> io::Result<Box<Self>> {
        let mut size = 0;
        // SAFETY: asking for the size with no list is how the API is used.
        let _ = unsafe { InitializeProcThreadAttributeList(None, 1, None, &mut size) };
        let mut this = Box::new(Self {
            buffer: vec![0; size],
            handles,
        });
        let list = this.list();
        // SAFETY: the buffer has the size asked for, and the handles live in
        // the same box as the list that points at them.
        unsafe {
            InitializeProcThreadAttributeList(Some(list), 1, None, &mut size)?;
            UpdateProcThreadAttribute(
                list,
                0,
                PROC_THREAD_ATTRIBUTE_HANDLE_LIST as usize,
                Some(this.handles.as_ptr().cast()),
                size_of::<[HANDLE; 3]>(),
                None,
                None,
            )?;
        }
        Ok(this)
    }

    fn list(&mut self) -> LPPROC_THREAD_ATTRIBUTE_LIST {
        LPPROC_THREAD_ATTRIBUTE_LIST(self.buffer.as_mut_ptr().cast())
    }
}

impl Drop for Inheriting {
    fn drop(&mut self) {
        // SAFETY: the list was initialized in new.
        unsafe { DeleteProcThreadAttributeList(self.list()) };
    }
}

/// Starts `argv`, as `user` when given and as the system otherwise.
pub fn spawn(
    argv: &[String],
    env: &[(String, String)],
    cwd: Option<&str>,
    user: Option<&User>,
) -> io::Result<Child> {
    if argv.is_empty() {
        return Err(io::Error::other("There's no command to run"));
    }
    let (stdin_read, stdin_write) = pipe()?;
    let (stdout_read, stdout_write) = pipe()?;
    let (stderr_read, stderr_write) = pipe()?;
    for parent in [&stdin_write, &stdout_read, &stderr_read] {
        not_inherited(parent)?;
    }
    let (variables, home) = match user {
        Some(user) => (user.environment()?, Some(user.profile()?)),
        None => (std::env::vars().collect(), None),
    };
    let environment = block(&merged(variables, env));
    let directory = cwd.map(str::to_owned).or(home).map(|path| wide(&path));
    let mut line = wide(&command_line(argv));
    let mut desktop = wide("winsta0\\default");
    let mut inheriting =
        Inheriting::new([raw(&stdin_read), raw(&stdout_write), raw(&stderr_write)])?;
    let mut startup = STARTUPINFOEXW::default();
    startup.StartupInfo.cb = size_of::<STARTUPINFOEXW>() as u32;
    startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = raw(&stdin_read);
    startup.StartupInfo.hStdOutput = raw(&stdout_write);
    startup.StartupInfo.hStdError = raw(&stderr_write);
    startup.lpAttributeList = inheriting.list();
    if user.is_some() {
        startup.StartupInfo.lpDesktop = PWSTR(desktop.as_mut_ptr());
    }
    let flags = CREATE_NO_WINDOW
        | CREATE_SUSPENDED
        | CREATE_UNICODE_ENVIRONMENT
        | EXTENDED_STARTUPINFO_PRESENT;
    let directory = directory
        .as_ref()
        .map_or(PCWSTR::null(), |path| PCWSTR(path.as_ptr()));
    let mut started = PROCESS_INFORMATION::default();
    // SAFETY: every pointer refers to a buffer that outlives the call, and
    // the handles CreateProcess returns are owned right after.
    unsafe {
        match user {
            Some(user) => CreateProcessAsUserW(
                Some(raw(&user.token)),
                PCWSTR::null(),
                Some(PWSTR(line.as_mut_ptr())),
                None,
                None,
                true,
                flags,
                Some(environment.as_ptr().cast()),
                directory,
                &startup.StartupInfo,
                &mut started,
            )?,
            None => CreateProcessW(
                PCWSTR::null(),
                Some(PWSTR(line.as_mut_ptr())),
                None,
                None,
                true,
                flags,
                Some(environment.as_ptr().cast()),
                directory,
                &startup.StartupInfo,
                &mut started,
            )?,
        }
    }
    drop(inheriting);
    let process = owned(started.hProcess);
    let thread = owned(started.hThread);
    // SAFETY: the job is owned right away, and the process waits suspended
    // until it is in it.
    let job = owned(unsafe { CreateJobObjectW(None, PCWSTR::null()) }?);
    unsafe {
        AssignProcessToJobObject(raw(&job), raw(&process))?;
        ResumeThread(raw(&thread));
    }
    Ok(Child {
        process,
        job,
        stdin: File::from(stdin_write),
        stdout: File::from(stdout_read),
        stderr: File::from(stderr_read),
    })
}
