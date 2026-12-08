use std::collections::HashMap;
use std::fs::File;
use std::os::fd::{BorrowedFd, RawFd};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::OpenOptionsExt;
use std::path::PathBuf;

use zbus::{Fd, Variant};

use crate::portal::{
    ALLOW_ACCESSIBILITY, ALLOW_BUS, EXPOSE_PIDS, NO_NETWORK, SANDBOX, SHARE_DISPLAY, SHARE_GPU,
    SHARE_PIDS, SHARE_SOUND, WATCH_BUS,
};

const STANDARD_STREAMS: [RawFd; 3] = [0, 1, 2];
const SWITCHES: [(&str, u32); 5] = [
    ("--sandbox", SANDBOX),
    ("--watch-bus", WATCH_BUS),
    ("--no-network", NO_NETWORK),
    ("--share-pids", SHARE_PIDS),
    ("--expose-pids", EXPOSE_PIDS),
];
const SANDBOX_FLAGS: [(&str, u32); 5] = [
    ("share-display", SHARE_DISPLAY),
    ("share-sound", SHARE_SOUND),
    ("share-gpu", SHARE_GPU),
    ("allow-dbus", ALLOW_BUS),
    ("allow-a11y", ALLOW_ACCESSIBILITY),
];

/// The arguments of the portal's `Spawn`, in its order.
type Arguments<'a> = (
    Vec<u8>,
    Vec<Vec<u8>>,
    HashMap<u32, Fd<'a>>,
    &'a HashMap<String, String>,
    u32,
    HashMap<&'static str, Variant<'a>>,
);

/// What `flatpak-spawn`'s command line asks the portal for.
#[derive(Default)]
pub struct Request {
    directory: Option<PathBuf>,
    command: Vec<String>,
    forwarded: Vec<RawFd>,
    environment: HashMap<String, String>,
    flags: u32,
    sandbox_flags: u32,
    exposed: Vec<File>,
    exposed_read_only: Vec<File>,
}

fn sandbox_flag(name: &str) -> Result<u32, String> {
    SANDBOX_FLAGS
        .iter()
        .find(|(flag, _)| *flag == name)
        .map(|(_, bit)| *bit)
        .or_else(|| name.parse().ok())
        .ok_or_else(|| format!("Unknown sandbox flag {name}"))
}

fn open_fd(argument: &str) -> Result<RawFd, String> {
    let fd: RawFd = argument
        .parse()
        .map_err(|_| format!("Invalid fd {argument}"))?;
    if unsafe { libc::fcntl(fd, libc::F_GETFD) } < 0 {
        return Err(format!("fd {fd} isn't open"));
    }
    Ok(fd)
}

fn path_handle(path: &str) -> Result<File, String> {
    File::options()
        .read(true)
        .custom_flags(libc::O_PATH)
        .open(path)
        .map_err(|error| format!("{path}: {error}"))
}

fn handles(files: &[File]) -> Variant<'_> {
    Variant::from(files.iter().map(Fd::from).collect::<Vec<_>>())
}

fn bytestring(bytes: &[u8]) -> Vec<u8> {
    bytes.iter().copied().chain([0]).collect()
}

impl Request {
    pub fn read(arguments: &[String]) -> Result<Self, String> {
        let mut request = Self::default();
        let mut rest = arguments.iter();
        while let Some(argument) = rest.next() {
            if !argument.starts_with("--") {
                request.command = std::iter::once(argument).chain(rest).cloned().collect();
                break;
            }
            if let Some((_, bit)) = SWITCHES.iter().find(|(switch, _)| switch == argument) {
                request.flags |= bit;
                continue;
            }
            let (name, value) = argument
                .split_once('=')
                .ok_or_else(|| format!("Unknown option {argument}"))?;
            match name {
                "--directory" => request.directory = Some(PathBuf::from(value)),
                "--forward-fd" => request.forwarded.push(open_fd(value)?),
                "--env" => {
                    let (variable, value) = value
                        .split_once('=')
                        .ok_or_else(|| format!("Invalid environment variable {value}"))?;
                    request
                        .environment
                        .insert(variable.to_owned(), value.to_owned());
                }
                "--sandbox-flag" => request.sandbox_flags |= sandbox_flag(value)?,
                "--sandbox-expose-path" => request.exposed.push(path_handle(value)?),
                "--sandbox-expose-path-ro" => request.exposed_read_only.push(path_handle(value)?),
                _ => return Err(format!("Unknown option {argument}")),
            }
        }
        if request.command.is_empty() {
            return Err("No command given".into());
        }
        Ok(request)
    }

    fn directory(&self) -> Result<Vec<u8>, String> {
        let directory = match &self.directory {
            Some(directory) => directory.clone(),
            None => std::env::current_dir().map_err(|error| error.to_string())?,
        };
        Ok(bytestring(directory.as_os_str().as_bytes()))
    }

    fn fds(&self) -> HashMap<u32, Fd<'_>> {
        STANDARD_STREAMS
            .iter()
            .chain(&self.forwarded)
            .map(|fd| {
                let borrowed = unsafe { BorrowedFd::borrow_raw(*fd) };
                (*fd as u32, Fd::from(borrowed))
            })
            .collect()
    }

    fn options(&self) -> HashMap<&'static str, Variant<'_>> {
        let mut options = HashMap::new();
        if self.sandbox_flags != 0 {
            options.insert("sandbox-flags", Variant::from(self.sandbox_flags));
        }
        if !self.exposed.is_empty() {
            options.insert("sandbox-expose-fd", handles(&self.exposed));
        }
        if !self.exposed_read_only.is_empty() {
            options.insert("sandbox-expose-fd-ro", handles(&self.exposed_read_only));
        }
        options
    }

    pub fn arguments(&self) -> Result<Arguments<'_>, String> {
        let argv = self
            .command
            .iter()
            .map(|argument| bytestring(argument.as_bytes()))
            .collect();
        Ok((
            self.directory()?,
            argv,
            self.fds(),
            &self.environment,
            self.flags,
            self.options(),
        ))
    }
}
