use std::collections::HashSet;
use std::io;
use std::net::Ipv4Addr;
use std::os::fd::{AsRawFd, OwnedFd};

use nix::ifaddrs::getifaddrs;
use nix::net::if_::InterfaceFlags;
use nix::sys::socket::{
    self, AddressFamily, MsgFlags, NetlinkAddr, SockFlag, SockProtocol, SockType,
};
use tokio::io::unix::AsyncFd;

pub struct Changes(AsyncFd<OwnedFd>);

impl Changes {
    pub fn listen() -> io::Result<Self> {
        let socket = socket::socket(
            AddressFamily::Netlink,
            SockType::Raw,
            SockFlag::SOCK_NONBLOCK | SockFlag::SOCK_CLOEXEC,
            SockProtocol::NetlinkRoute,
        )?;
        let groups = nix::libc::RTMGRP_LINK | nix::libc::RTMGRP_IPV4_IFADDR;
        socket::bind(socket.as_raw_fd(), &NetlinkAddr::new(0, groups as u32))?;
        // SAFETY: The owned socket stays open until AsyncFd deregisters it.
        Ok(Self(unsafe {
            AsyncFd::register_with_interest(socket, tokio::io::Interest::READABLE)?
        }))
    }

    pub async fn changed(&self) -> io::Result<()> {
        self.0
            .async_io(tokio::io::Interest::READABLE, |socket| {
                match socket::recv(socket.as_raw_fd(), &mut [0; 1], MsgFlags::empty()) {
                    Ok(_) | Err(nix::errno::Errno::ENOBUFS) => Ok(()),
                    Err(error) => Err(error.into()),
                }
            })
            .await
    }
}

pub fn multicast_addresses(home: &HashSet<String>) -> Vec<Ipv4Addr> {
    if home.is_empty() {
        return Vec::new();
    }
    let Ok(interfaces) = getifaddrs() else {
        return Vec::new();
    };
    let mut addresses: Vec<Ipv4Addr> = interfaces
        .filter(|interface| {
            let flags = interface.flags;
            flags.contains(
                InterfaceFlags::IFF_UP
                    | InterfaceFlags::IFF_RUNNING
                    | InterfaceFlags::IFF_MULTICAST,
            ) && !flags.contains(InterfaceFlags::IFF_LOOPBACK)
                && home.contains(&interface.interface_name)
        })
        .filter_map(|interface| Some(interface.address?.as_sockaddr_in()?.ip()))
        .collect();
    addresses.sort();
    addresses.dedup();
    addresses
}

pub fn same_subnet_addresses(address: Ipv4Addr) -> impl Iterator<Item = Ipv4Addr> {
    let [a, b, c, own] = address.octets();
    (1..=254)
        .filter(move |host| *host != own)
        .map(move |host| Ipv4Addr::new(a, b, c, host))
}
