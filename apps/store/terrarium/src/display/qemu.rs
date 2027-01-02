//! QEMU's `org.qemu.Display1`, spoken as a peer over the connection the
//! machines service hands over: the console to listen to and resize, its
//! keyboard and mouse, and the listener QEMU sends the screen to.

use std::os::unix::net::UnixStream;

use luft_dbus_macros::introspect;
use tokio::sync::{mpsc, oneshot};
use zbus::connection::Builder;
use zbus::{Connection, Fd, OwnedFd, interface, proxy};

const CONSOLE: &str = "/org/qemu/Display1/Console_0";
const LISTENER: &str = "/org/qemu/Display1/Listener";
const MAP: &str = "org.qemu.Display1.Listener.Unix.Map";
const DMABUF: &str = "org.qemu.Display1.Listener.Unix.ScanoutDMABUF2";

#[introspect]
#[proxy(
    interface = "org.qemu.Display1.Console",
    default_service = "org.qemu",
    default_path = "/org/qemu/Display1/Console_0"
)]
pub trait Console {
    fn register_listener(&self, listener: Fd<'_>) -> zbus::Result<()>;

    #[zbus(name = "SetUIInfo")]
    fn set_ui_info(
        &self,
        width_mm: u16,
        height_mm: u16,
        xoff: i32,
        yoff: i32,
        width: u32,
        height: u32,
    ) -> zbus::Result<()>;
}

#[introspect]
#[proxy(
    interface = "org.qemu.Display1.Keyboard",
    default_service = "org.qemu",
    default_path = "/org/qemu/Display1/Console_0"
)]
pub trait Keyboard {
    #[zbus(no_reply)]
    fn press(&self, keycode: u32) -> zbus::Result<()>;

    #[zbus(no_reply)]
    fn release(&self, keycode: u32) -> zbus::Result<()>;
}

#[introspect]
#[proxy(
    interface = "org.qemu.Display1.Mouse",
    default_service = "org.qemu",
    default_path = "/org/qemu/Display1/Console_0"
)]
pub trait Mouse {
    #[zbus(no_reply)]
    fn press(&self, button: u32) -> zbus::Result<()>;

    #[zbus(no_reply)]
    fn release(&self, button: u32) -> zbus::Result<()>;

    #[zbus(no_reply)]
    fn set_abs_position(&self, x: u32, y: u32) -> zbus::Result<()>;

    #[zbus(no_reply)]
    fn rel_motion(&self, dx: i32, dy: i32) -> zbus::Result<()>;

    #[zbus(property)]
    fn is_absolute(&self) -> zbus::Result<bool>;
}

pub struct Plane {
    pub fd: OwnedFd,
    pub offset: u32,
    pub stride: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

pub struct Dmabuf {
    pub planes: Vec<Plane>,
    pub width: u32,
    pub height: u32,
    pub fourcc: u32,
    pub modifier: u64,
    pub y_inverted: bool,
}

/// What QEMU tells the listener, in the order it told it.
pub enum Frame {
    /// The screen now lives in this dma-buf, drawn by QEMU on the GPU.
    Dmabuf(Dmabuf),
    /// The screen now lives in this shared memory.
    Mapped {
        fd: OwnedFd,
        offset: u32,
        width: u32,
        height: u32,
        stride: u32,
        format: u32,
    },
    /// The whole screen, copied over the connection.
    Pixels {
        width: u32,
        height: u32,
        stride: u32,
        format: u32,
        data: Vec<u8>,
    },
    /// Part of the screen, copied over the connection.
    PixelsChanged {
        rect: Rect,
        stride: u32,
        data: Vec<u8>,
    },
    /// Part of the shared screen changed. QEMU waits for `drawn` before it
    /// draws into a dma-buf again.
    Changed {
        rect: Rect,
        drawn: Option<oneshot::Sender<()>>,
    },
    Disabled,
    Cursor {
        width: i32,
        height: i32,
        hot_x: i32,
        hot_y: i32,
        data: Vec<u8>,
    },
    Pointer {
        x: i32,
        y: i32,
        shown: bool,
    },
}

struct Listener(mpsc::UnboundedSender<Frame>);

impl Listener {
    fn tell(&self, frame: Frame) {
        let _ = self.0.send(frame);
    }
}

#[introspect]
#[interface(name = "org.qemu.Display1.Listener", spawn = false)]
impl Listener {
    async fn scanout(
        &self,
        width: u32,
        height: u32,
        stride: u32,
        pixman_format: u32,
        data: Vec<u8>,
    ) {
        self.tell(Frame::Pixels {
            width,
            height,
            stride,
            format: pixman_format,
            data,
        });
    }

    #[allow(clippy::too_many_arguments)]
    async fn update(
        &self,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        stride: u32,
        _pixman_format: u32,
        data: Vec<u8>,
    ) {
        self.tell(Frame::PixelsChanged {
            rect: Rect {
                x,
                y,
                width,
                height,
            },
            stride,
            data,
        });
    }

    #[zbus(name = "UpdateDMABUF")]
    async fn update_dmabuf(&self, x: i32, y: i32, width: i32, height: i32) {
        let (drawn, shown) = oneshot::channel();
        self.tell(Frame::Changed {
            rect: Rect {
                x,
                y,
                width,
                height,
            },
            drawn: Some(drawn),
        });
        let _ = shown.await;
    }

    async fn disable(&self) {
        self.tell(Frame::Disabled);
    }

    async fn mouse_set(&self, x: i32, y: i32, on: i32) {
        self.tell(Frame::Pointer {
            x,
            y,
            shown: on != 0,
        });
    }

    async fn cursor_define(&self, width: i32, height: i32, hot_x: i32, hot_y: i32, data: Vec<u8>) {
        self.tell(Frame::Cursor {
            width,
            height,
            hot_x,
            hot_y,
            data,
        });
    }

    #[zbus(property)]
    fn interfaces(&self) -> Vec<String> {
        vec![MAP.to_owned(), DMABUF.to_owned()]
    }
}

struct Map(mpsc::UnboundedSender<Frame>);

#[introspect]
#[interface(name = "org.qemu.Display1.Listener.Unix.Map", spawn = false)]
impl Map {
    async fn scanout_map(
        &self,
        memfd: OwnedFd,
        offset: u32,
        width: u32,
        height: u32,
        stride: u32,
        pixman_format: u32,
    ) {
        let _ = self.0.send(Frame::Mapped {
            fd: memfd,
            offset,
            width,
            height,
            stride,
            format: pixman_format,
        });
    }

    async fn update_map(&self, x: i32, y: i32, width: i32, height: i32) {
        let _ = self.0.send(Frame::Changed {
            rect: Rect {
                x,
                y,
                width,
                height,
            },
            drawn: None,
        });
    }
}

struct Dmabufs(mpsc::UnboundedSender<Frame>);

#[introspect]
#[interface(name = "org.qemu.Display1.Listener.Unix.ScanoutDMABUF2", spawn = false)]
impl Dmabufs {
    #[zbus(name = "ScanoutDMABUF2")]
    #[allow(clippy::too_many_arguments)]
    async fn scanout_dmabuf2(
        &self,
        dmabuf: Vec<OwnedFd>,
        _x: u32,
        _y: u32,
        _width: u32,
        _height: u32,
        offset: Vec<u32>,
        stride: Vec<u32>,
        _num_planes: u32,
        fourcc: u32,
        backing_width: u32,
        backing_height: u32,
        modifier: u64,
        y0_top: bool,
    ) {
        let planes = dmabuf
            .into_iter()
            .zip(offset)
            .zip(stride)
            .map(|((fd, offset), stride)| Plane { fd, offset, stride })
            .collect();
        let _ = self.0.send(Frame::Dmabuf(Dmabuf {
            planes,
            width: backing_width,
            height: backing_height,
            fourcc,
            modifier,
            y_inverted: y0_top,
        }));
    }
}

pub struct Display {
    pub console: ConsoleProxy<'static>,
    pub keyboard: KeyboardProxy<'static>,
    pub mouse: MouseProxy<'static>,
}

impl Display {
    pub async fn connect(socket: std::os::fd::OwnedFd) -> zbus::Result<Self> {
        let connection = Builder::unix_stream(UnixStream::from(socket))
            .p2p()
            .build()
            .await?;
        Ok(Self {
            console: ConsoleProxy::builder(&connection).build().await?,
            keyboard: KeyboardProxy::builder(&connection).build().await?,
            mouse: MouseProxy::builder(&connection)
                .path(CONSOLE)
                .build()
                .await?,
        })
    }

    /// Starts listening to the screen; QEMU stops sending it once the
    /// returned connection is dropped.
    pub async fn listen(&self, frames: mpsc::UnboundedSender<Frame>) -> zbus::Result<Connection> {
        let (ours, theirs) = UnixStream::pair()?;
        self.console.register_listener(Fd::from(&theirs)).await?;
        Builder::unix_stream(ours)
            .p2p()
            .serve_at(LISTENER, Listener(frames.clone()))
            .serve_at(LISTENER, Map(frames.clone()))
            .serve_at(LISTENER, Dmabufs(frames))
            .build()
            .await
    }
}
