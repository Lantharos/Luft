//! A bare connection to the session bus. The portal's answers come from the
//! sandbox's relay under the portal's own name rather than a connection's,
//! which strict libraries such as zbus refuse, so this reads them itself.

use std::collections::VecDeque;
use std::io;
use std::os::fd::OwnedFd;
use std::os::unix::net::UnixStream;
use std::path::PathBuf;

use serde::de::DeserializeOwned;

use crate::portal::message::{self, ERROR, Frame, Header, METHOD_RETURN, Outgoing, SIGNAL};
use crate::portal::{PORTAL_NAME, wire};

const BUS_NAME: &str = "org.freedesktop.DBus";
const BUS_PATH: &str = "/org/freedesktop/DBus";
const UNIX_PATH: &str = "unix:path=";

/// Writes `outgoing` to `stream` as message number `serial`.
pub fn send(stream: &UnixStream, outgoing: &Outgoing<'_>, serial: u32) -> io::Result<()> {
    wire::send(stream, &outgoing.bytes(serial), outgoing.fds())
}

fn address() -> Result<PathBuf, String> {
    if let Some(address) = std::env::var_os("DBUS_SESSION_BUS_ADDRESS") {
        let address = address.to_string_lossy();
        let path = address
            .strip_prefix(UNIX_PATH)
            .ok_or_else(|| format!("Unsupported session bus address {address}"))?;
        return Ok(PathBuf::from(path.split(',').next().unwrap_or(path)));
    }
    std::env::var_os("XDG_RUNTIME_DIR")
        .map(|runtime| PathBuf::from(runtime).join("bus"))
        .ok_or_else(|| "There's no session bus".to_owned())
}

pub struct Bus {
    stream: UnixStream,
    receiver: wire::Receiver,
    bytes: Vec<u8>,
    fds: Vec<OwnedFd>,
    pending: VecDeque<(Header, Frame)>,
    serial: u32,
}

impl Bus {
    pub fn connect() -> Result<Self, String> {
        let stream = UnixStream::connect(address()?).map_err(|error| error.to_string())?;
        let mut bus = Self {
            stream,
            receiver: wire::Receiver::default(),
            bytes: Vec::new(),
            fds: Vec::new(),
            pending: VecDeque::new(),
            serial: 1,
        };
        bus.authenticate()?;
        bus.call::<(String,)>(&Outgoing::method_call(
            BUS_NAME, BUS_PATH, BUS_NAME, "Hello",
        ))?;
        Ok(bus)
    }

    fn authenticate(&mut self) -> Result<(), String> {
        let uid = unsafe { libc::getuid() }.to_string();
        let hex: String = uid.bytes().map(|byte| format!("{byte:02x}")).collect();
        self.command(&format!("\0AUTH EXTERNAL {hex}"), "OK ")?;
        self.command("NEGOTIATE_UNIX_FD", "AGREE_UNIX_FD")?;
        wire::send(&self.stream, b"BEGIN\r\n", &[]).map_err(|error| error.to_string())
    }

    fn command(&mut self, command: &str, expected: &str) -> Result<(), String> {
        wire::send(&self.stream, format!("{command}\r\n").as_bytes(), &[])
            .map_err(|error| error.to_string())?;
        let line = loop {
            if let Some(end) = self.bytes.windows(2).position(|pair| pair == b"\r\n") {
                break self.bytes.drain(..end + 2).collect::<Vec<_>>();
            }
            self.receive()?;
        };
        if line.starts_with(expected.as_bytes()) {
            Ok(())
        } else {
            Err(format!(
                "The session bus refused: {}",
                String::from_utf8_lossy(&line).trim_end()
            ))
        }
    }

    fn receive(&mut self) -> Result<(), String> {
        match self
            .receiver
            .receive(&self.stream, &mut self.bytes, &mut self.fds)
        {
            Ok(true) => Ok(()),
            Ok(false) => Err("The session bus closed".into()),
            Err(error) => Err(error.to_string()),
        }
    }

    fn next(&mut self) -> Result<(Header, Frame), String> {
        loop {
            if let Some(message) = self.pending.pop_front() {
                return Ok(message);
            }
            self.receive()?;
            self.pending
                .extend(message::frames(&mut self.bytes, &mut self.fds)?);
        }
    }

    pub fn next_serial(&self) -> u32 {
        self.serial
    }

    pub fn writer(&self) -> Result<UnixStream, String> {
        self.stream.try_clone().map_err(|error| error.to_string())
    }

    /// Sends `call` and returns what it answers.
    pub fn call<T: DeserializeOwned>(&mut self, call: &Outgoing<'_>) -> Result<T, String> {
        let serial = self.serial;
        self.serial += 1;
        send(&self.stream, call, serial).map_err(|error| error.to_string())?;
        loop {
            let (header, frame) = self.next()?;
            if header.reply_serial != serial {
                continue;
            }
            let body = header.body(frame);
            return match header.kind {
                METHOD_RETURN => body
                    .deserialize_for_signature(format!("({})", header.signature).as_str())
                    .map(|(value, _)| value)
                    .map_err(|error| error.to_string()),
                ERROR => {
                    let text = body
                        .deserialize_for_signature::<_, (String,)>("(s)")
                        .map(|((text,), _)| text)
                        .unwrap_or_default();
                    Err(format!("{}: {text}", header.error_name))
                }
                _ => continue,
            };
        }
    }

    /// Waits until the portal says process `pid` ended, and returns how.
    pub fn exited(&mut self, pid: u32) -> Result<u32, String> {
        loop {
            let (header, frame) = self.next()?;
            if header.kind != SIGNAL
                || header.interface != PORTAL_NAME
                || header.member != "SpawnExited"
            {
                continue;
            }
            let ((exited, status), _) = header
                .body(frame)
                .deserialize_for_signature::<_, (u32, u32)>("(uu)")
                .map_err(|error| error.to_string())?;
            if exited == pid {
                return Ok(status);
            }
        }
    }
}
