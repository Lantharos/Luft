use std::fs;
use std::io;
use std::os::fd::OwnedFd;
use std::path::Path;

use rustix::io::Errno;
use rustix::net::netlink::{self, SocketAddrNetlink};
use rustix::net::{AddressFamily, RecvFlags, SocketFlags, SocketType, bind, recv, socket_with};
use tokio::io::unix::AsyncFd;

const KERNEL_EVENTS: u32 = 1;
const MESSAGE_SIZE: usize = 8192;
const HIDRAW: &str = "/sys/class/hidraw";
const USB_DEVICES: &str = "/sys/bus/usb/devices";
const FIDO_USAGE_PAGE: [u8; 3] = [0x06, 0xD0, 0xF1];
const SMART_CARD_CLASS: &str = "0b";
const SMART_CARD_INTERFACE: &str = "11/";

/// Something plugged in that could carry an administrator's way out.
#[derive(Debug, PartialEq, Eq)]
pub enum Plugged {
    SecurityKey,
    CardReader,
}

#[derive(Debug, PartialEq, Eq)]
enum Added<'a> {
    Hid(&'a str),
    CardReader,
}

fn parse(message: &[u8]) -> Option<Added<'_>> {
    let (mut action, mut subsystem, mut name, mut kind, mut interface) =
        (None, None, None, None, None);
    for field in message
        .split(|byte| *byte == 0)
        .filter_map(|field| std::str::from_utf8(field).ok())
    {
        let Some((key, value)) = field.split_once('=') else {
            continue;
        };
        match key {
            "ACTION" => action = Some(value),
            "SUBSYSTEM" => subsystem = Some(value),
            "DEVNAME" => name = Some(value),
            "DEVTYPE" => kind = Some(value),
            "INTERFACE" => interface = Some(value),
            _ => {}
        }
    }
    match (action?, subsystem?) {
        ("add", "hidraw") => Some(Added::Hid(name?)),
        ("add", "usb")
            if kind == Some("usb_interface")
                && interface.is_some_and(|class| class.starts_with(SMART_CARD_INTERFACE)) =>
        {
            Some(Added::CardReader)
        }
        _ => None,
    }
}

/// Whether the HID device behind `node` speaks FIDO, as its report descriptor says.
fn speaks_fido(node: &str) -> bool {
    let Some(node) = Path::new(node).file_name() else {
        return false;
    };
    fs::read(
        Path::new(HIDRAW)
            .join(node)
            .join("device/report_descriptor"),
    )
    .is_ok_and(|descriptor| {
        descriptor
            .windows(FIDO_USAGE_PAGE.len())
            .any(|item| item == FIDO_USAGE_PAGE)
    })
}

/// Whether a smart card reader is plugged in now.
pub fn card_reader_plugged() -> bool {
    fs::read_dir(USB_DEVICES)
        .into_iter()
        .flatten()
        .flatten()
        .any(|entry| {
            fs::read_to_string(entry.path().join("bInterfaceClass"))
                .is_ok_and(|class| class.trim() == SMART_CARD_CLASS)
        })
}

/// The kernel's announcements of new devices, read as they come.
pub struct Devices {
    socket: AsyncFd<OwnedFd>,
}

impl Devices {
    pub fn open() -> io::Result<Self> {
        let socket = socket_with(
            AddressFamily::NETLINK,
            SocketType::DGRAM,
            SocketFlags::CLOEXEC | SocketFlags::NONBLOCK,
            Some(netlink::KOBJECT_UEVENT),
        )?;
        bind(&socket, &SocketAddrNetlink::new(0, KERNEL_EVENTS))?;
        // SAFETY: the AsyncFd owns the socket, so its descriptor stays open for its whole life.
        let socket = unsafe { AsyncFd::register(socket)? };
        Ok(Self { socket })
    }

    pub async fn next(&self) -> io::Result<Plugged> {
        let mut message = [0u8; MESSAGE_SIZE];
        loop {
            let mut ready = self.socket.readable().await?;
            let length = match recv(ready.get_inner(), &mut message, RecvFlags::DONTWAIT) {
                Ok((length, _)) => length.min(MESSAGE_SIZE),
                Err(Errno::AGAIN) => {
                    ready.clear_ready();
                    continue;
                }
                Err(Errno::NOBUFS) => continue,
                Err(error) => return Err(error.into()),
            };
            match parse(&message[..length]) {
                Some(Added::Hid(node)) if speaks_fido(node) => return Ok(Plugged::SecurityKey),
                Some(Added::CardReader) => return Ok(Plugged::CardReader),
                _ => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_new_hid_devices_and_card_readers() {
        let key = b"add@/devices/virtual/misc/uhid/0003:1209:4C55.0001/hidraw/hidraw0\0ACTION=add\0DEVPATH=/devices/virtual/misc/uhid/0003:1209:4C55.0001/hidraw/hidraw0\0SUBSYSTEM=hidraw\0MAJOR=241\0MINOR=0\0DEVNAME=hidraw0\0SEQNUM=4100\0";
        assert_eq!(parse(key), Some(Added::Hid("hidraw0")));
        let reader = b"add@/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.0\0ACTION=add\0DEVPATH=/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.0\0SUBSYSTEM=usb\0DEVTYPE=usb_interface\0PRODUCT=4e6/5116/100\0INTERFACE=11/0/0\0SEQNUM=4101\0";
        assert_eq!(parse(reader), Some(Added::CardReader));
        let storage = b"add@/devices/pci0000:00/0000:00:14.0/usb1/1-3/1-3:1.0\0ACTION=add\0DEVPATH=/devices/pci0000:00/0000:00:14.0/usb1/1-3/1-3:1.0\0SUBSYSTEM=usb\0DEVTYPE=usb_interface\0INTERFACE=8/6/80\0SEQNUM=4102\0";
        assert_eq!(parse(storage), None);
        let gone = b"remove@/devices/virtual/misc/uhid/0003:1209:4C55.0001/hidraw/hidraw0\0ACTION=remove\0SUBSYSTEM=hidraw\0DEVNAME=hidraw0\0SEQNUM=4103\0";
        assert_eq!(parse(gone), None);
    }
}
