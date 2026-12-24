use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4};

use socket2::{Domain, Protocol, SockRef, Socket, Type};
use tokio::net::UdpSocket;

use crate::localsend::protocol::PORT;

pub const GROUP: Ipv4Addr = Ipv4Addr::new(224, 0, 0, 167);

pub struct Multicast {
    socket: UdpSocket,
    joined: Vec<Ipv4Addr>,
    sending: tokio::sync::Mutex<()>,
}

impl Multicast {
    pub fn bind(addresses: &[Ipv4Addr]) -> io::Result<Self> {
        let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
        socket.set_reuse_address(true)?;
        socket.set_reuse_port(true)?;
        socket.set_multicast_loop_v4(true)?;
        socket.set_multicast_ttl_v4(1)?;
        socket.set_nonblocking(true)?;
        socket.bind(&SocketAddr::from(SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, PORT)).into())?;
        let mut joined = Vec::new();
        for &address in addresses {
            match socket.join_multicast_v4(&GROUP, &address) {
                Ok(()) => joined.push(address),
                Err(error) => eprintln!("luft-post: couldn't join multicast on {address}: {error}"),
            }
        }
        Ok(Self {
            socket: UdpSocket::from_std(socket.into())?,
            joined,
            sending: Default::default(),
        })
    }

    pub async fn send(&self, message: &[u8]) {
        let _one_at_a_time = self.sending.lock().await;
        for address in &self.joined {
            if SockRef::from(&self.socket)
                .set_multicast_if_v4(address)
                .is_ok()
            {
                let _ = self.socket.send_to(message, (GROUP, PORT)).await;
            }
        }
    }

    pub async fn receive(&self, buffer: &mut [u8]) -> io::Result<(usize, SocketAddr)> {
        self.socket.recv_from(buffer).await
    }
}
