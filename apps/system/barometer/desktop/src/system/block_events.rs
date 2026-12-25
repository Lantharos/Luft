use std::io;
use std::os::fd::OwnedFd;

use rustix::io::Errno;
use rustix::net::netlink::{self, SocketAddrNetlink};
use rustix::net::{AddressFamily, RecvFlags, SocketFlags, SocketType, bind, recv, socket_with};

const UDEV_EVENTS: u32 = 2;
const MESSAGE_SIZE: usize = 16384;

/// What udev announces about drives once it knows them: plugged in, taken out, a card inserted, resized or repartitioned.
pub struct BlockEvents {
    socket: OwnedFd,
}

impl BlockEvents {
    pub fn open() -> io::Result<Self> {
        let socket = socket_with(
            AddressFamily::NETLINK,
            SocketType::DGRAM,
            SocketFlags::CLOEXEC | SocketFlags::NONBLOCK,
            Some(netlink::KOBJECT_UEVENT),
        )?;
        bind(&socket, &SocketAddrNetlink::new(0, UDEV_EVENTS))?;
        Ok(Self { socket })
    }

    /// Whether any drive changed since the last time.
    pub fn drain(&self) -> bool {
        let mut message = [0u8; MESSAGE_SIZE];
        let mut changed = false;
        loop {
            match recv(&self.socket, &mut message, RecvFlags::DONTWAIT) {
                Ok((length, _)) => changed |= about_a_drive(&message[..length.min(MESSAGE_SIZE)]),
                Err(Errno::NOBUFS) => changed = true,
                Err(Errno::INTR) => {}
                Err(_) => return changed,
            }
        }
    }
}

fn about_a_drive(message: &[u8]) -> bool {
    message
        .split(|byte| *byte == 0)
        .any(|field| field.ends_with(b"SUBSYSTEM=block"))
}
