//! vsock through the viosock driver's Winsock provider. The driver picks
//! the address family when it loads and says which over an ioctl.

use std::io;
use std::net::TcpStream;
use std::os::windows::io::FromRawSocket;

use windows::Win32::Foundation::{CloseHandle, GENERIC_READ};
use windows::Win32::Networking::WinSock::{
    INVALID_SOCKET, SOCK_STREAM, SOCKADDR, SOCKET, SOCKET_ERROR, SOMAXCONN, WSADATA,
    WSAGetLastError, WSAStartup, accept, bind, listen, socket,
};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, OPEN_EXISTING,
};
use windows::Win32::System::IO::DeviceIoControl;
use windows::core::w;

const IOCTL_GET_AF: u32 = 0x0801_300C;
const ANY_CID: u32 = u32::MAX;

#[repr(C)]
struct SockaddrVm {
    family: u16,
    reserved: u16,
    port: u32,
    cid: u32,
}

fn last_error() -> io::Error {
    // SAFETY: WSAGetLastError only reads this thread's last Winsock error.
    io::Error::from_raw_os_error(unsafe { WSAGetLastError() }.0)
}

fn address_family() -> io::Result<u16> {
    // SAFETY: the path is a static wide string; the handle is closed below.
    let device = unsafe {
        CreateFileW(
            w!(r"\\.\Viosock"),
            GENERIC_READ.0,
            FILE_SHARE_READ,
            None,
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            None,
        )
    }?;
    let mut family = 0u32;
    let mut returned = 0;
    // SAFETY: the output buffer is a u32, which is what the ioctl writes.
    let asked = unsafe {
        DeviceIoControl(
            device,
            IOCTL_GET_AF,
            None,
            0,
            Some((&raw mut family).cast()),
            4,
            Some(&mut returned),
            None,
        )
    };
    // SAFETY: the handle came from CreateFileW above.
    let _ = unsafe { CloseHandle(device) };
    asked?;
    Ok(family as u16)
}

pub struct Listener(SOCKET);

impl Listener {
    pub fn bind(port: u32) -> io::Result<Self> {
        let family = address_family()?;
        let mut data = WSADATA::default();
        // SAFETY: data is a WSADATA for WSAStartup to fill in.
        let started = unsafe { WSAStartup(0x0202, &mut data) };
        if started != 0 {
            return Err(io::Error::from_raw_os_error(started));
        }
        // SAFETY: plain Winsock calls on a socket this function owns.
        unsafe {
            let listening = socket(i32::from(family), SOCK_STREAM, 0)?;
            if listening == INVALID_SOCKET {
                return Err(last_error());
            }
            let address = SockaddrVm {
                family,
                reserved: 0,
                port,
                cid: ANY_CID,
            };
            if bind(
                listening,
                (&raw const address).cast::<SOCKADDR>(),
                size_of::<SockaddrVm>() as i32,
            ) == SOCKET_ERROR
                || listen(listening, SOMAXCONN as i32) == SOCKET_ERROR
            {
                return Err(last_error());
            }
            Ok(Self(listening))
        }
    }

    /// The next connection, as a stream whose reads and writes go through
    /// the provider like any socket's.
    pub fn accept(&self) -> io::Result<TcpStream> {
        // SAFETY: the listening socket stays open as long as self.
        let connection = unsafe { accept(self.0, None, None) }?;
        // SAFETY: accept returned a new socket nothing else owns.
        Ok(unsafe { TcpStream::from_raw_socket(connection.0 as u64) })
    }
}
