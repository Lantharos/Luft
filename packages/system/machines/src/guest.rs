//! What the machines service and the guest agents say to each other over
//! vsock: one line of JSON asking for something, then frames each way.
//! A frame is its kind, the length of what it carries as a little-endian
//! u32, and that many bytes. Answers that are JSON, such as a Windows
//! machine's apps, come as data frames holding one JSON value per line.

use std::io::{self, Read, Write};

use serde::{Deserialize, Serialize};

use crate::types::Command;

pub const PORT: u32 = 7100;
pub const READY_PORT: &str = "com.lantharos.machines.ready";
pub const TOKEN: &str = "opt/com.lantharos.machines/token";
/// How a Windows machine's token starts among its SMBIOS OEM strings.
pub const SMBIOS_TOKEN: &str = "com.lantharos.machines.token:";
pub const LONGEST_FRAME: u32 = 1 << 20;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Ping,
    Run {
        command: Command,
    },
    Read {
        path: String,
    },
    Write {
        path: String,
        mode: u32,
    },
    /// Windows: sets the clock, after the machine woke.
    Clock {
        unix_ms: i64,
    },
    /// Windows: the apps the Start menu lists, as one `App` per line.
    Apps,
    /// Windows: opens an app the way its Start menu entry does.
    Launch {
        app: String,
    },
    /// Windows: the windows on the desktop, then every change to them, as
    /// one `WindowEvent` per line until the caller hangs up.
    Windows,
    /// Windows: seamless windows, with `seamless::FromHost` lines going in
    /// and `seamless::FromGuest` lines coming out until the caller hangs up.
    Seamless,
    /// Windows: what Windows needs of its memory, as one `MemoryNeed` per
    /// line whenever it changes, until the caller hangs up.
    Memory,
}

/// How much memory Windows uses and could still use, in bytes, leaving out
/// what the balloon holds.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryNeed {
    /// What programs and Windows have committed to, which Windows has to be
    /// able to keep in memory or its page file.
    pub committed: u64,
    /// Free and standby memory Windows can hand out at once.
    pub available: u64,
    /// Whether Windows says its memory runs low.
    pub low: bool,
}

/// A window on a Windows machine's desktop, in screen pixels.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Window {
    pub id: u64,
    /// The app the window belongs to, as `App::id` names it, when known.
    pub app: Option<String>,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum WindowEvent {
    /// A window appeared, or was there when the caller asked.
    Shown {
        window: Window,
    },
    /// Its title, place or size changed.
    Changed {
        window: Window,
    },
    Hidden {
        id: u64,
    },
    Focused {
        id: u64,
    },
    /// Every shown window, topmost first.
    Stacking {
        ids: Vec<u64>,
    },
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Asking {
    pub token: String,
    pub request: Request,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Frame {
    Stdout = 1,
    Stderr = 2,
    Data = 3,
    End = 4,
    Error = 5,
}

impl Frame {
    pub fn from_byte(byte: u8) -> Option<Self> {
        [
            Self::Stdout,
            Self::Stderr,
            Self::Data,
            Self::End,
            Self::Error,
        ]
        .into_iter()
        .find(|frame| *frame as u8 == byte)
    }
}

pub fn header(frame: Frame, length: usize) -> [u8; 5] {
    let length = u32::try_from(length).expect("frames are shorter than 4 GB");
    let mut header = [frame as u8, 0, 0, 0, 0];
    header[1..].copy_from_slice(&length.to_le_bytes());
    header
}

pub fn parse_header(header: [u8; 5]) -> io::Result<(Frame, u32)> {
    let frame = Frame::from_byte(header[0])
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "unknown frame"))?;
    let length = u32::from_le_bytes(header[1..].try_into().expect("four bytes"));
    if length > LONGEST_FRAME {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "frame too long"));
    }
    Ok((frame, length))
}

pub fn write_frame(writer: &mut impl Write, frame: Frame, data: &[u8]) -> io::Result<()> {
    writer.write_all(&header(frame, data.len()))?;
    writer.write_all(data)?;
    writer.flush()
}

pub fn read_frame(reader: &mut impl Read) -> io::Result<(Frame, Vec<u8>)> {
    let mut header = [0; 5];
    reader.read_exact(&mut header)?;
    let (frame, length) = parse_header(header)?;
    let mut data = vec![0; length as usize];
    reader.read_exact(&mut data)?;
    Ok((frame, data))
}

pub fn exit_code(data: &[u8]) -> Option<i32> {
    Some(i32::from_le_bytes(data.try_into().ok()?))
}
