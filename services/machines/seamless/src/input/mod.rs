//! The desktop's pointer and keyboard, forwarded to whichever guest window
//! they are over or in.

mod keyboard;
mod pointer;
mod scancodes;

use std::time::{Duration, Instant};

use luft_machines::seamless::Cursor;
use smithay_client_toolkit::data_device_manager::data_device::DataDevice;
use smithay_client_toolkit::reexports::calloop::RegistrationToken;
use wayland_client::protocol::wl_keyboard::WlKeyboard;
use wayland_client::protocol::wl_pointer::WlPointer;
use wayland_client::protocol::wl_seat::WlSeat;
use wayland_protocols::wp::cursor_shape::v1::client::wp_cursor_shape_device_v1::WpCursorShapeDeviceV1;

pub use keyboard::KeyboardData;
pub use pointer::PointerData;

/// How soon after a click a popup counts as opened by it, and takes the
/// pointer until it's dismissed.
const OPENED_BY_CLICK: Duration = Duration::from_millis(600);

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Part {
    Content,
    Margin,
}

#[derive(Clone, Copy)]
pub struct Over {
    pub id: u64,
    pub part: Part,
    pub serial: u32,
}

/// A press the guest is asked about before it goes anywhere: on a title bar
/// it moves the window instead.
pub struct Asking {
    pub id: u64,
    pub serial: u32,
    pub question: u32,
    pub released: bool,
}

pub struct Repeat {
    pub delay: Duration,
    pub interval: Option<Duration>,
}

impl Default for Repeat {
    fn default() -> Self {
        Self {
            delay: Duration::from_millis(600),
            interval: Some(Duration::from_millis(40)),
        }
    }
}

#[derive(Default)]
pub struct Input {
    pub seat: Option<WlSeat>,
    pub pointer: Option<WlPointer>,
    pub keyboard: Option<WlKeyboard>,
    pub data_device: Option<DataDevice>,
    pub cursor_shape: Option<WpCursorShapeDeviceV1>,
    /// The cursor the guest shows over its windows.
    pub cursor: Option<Cursor>,
    pub cursor_surface: Option<crate::cursor::Drawn>,
    pub over: Option<Over>,
    pub at: (f64, f64),
    pub asking: Option<Asking>,
    questions: u32,
    pub caption_clicked: Option<(u64, Instant)>,
    pub pressed: Option<(u32, Instant)>,
    /// The latest serial of a press, for popups, moves and activation.
    pub serial: u32,
    pub focus: Option<u64>,
    pub focus_serial: u32,
    pub said_focus: Option<u64>,
    pub held: Vec<u32>,
    pub repeat: Repeat,
    pub repeating: Option<(u32, RegistrationToken)>,
    pub blurring: Option<RegistrationToken>,
    pub scrolled: Scrolled,
}

#[derive(Default)]
pub struct Scrolled {
    pub notches: (i32, i32),
    pub smooth: (f64, f64),
}

impl Input {
    /// The seat and serial a popup grabs with, when a click just opened it.
    pub fn grab(&self) -> Option<(WlSeat, u32)> {
        let (serial, at) = self.pressed?;
        (at.elapsed() < OPENED_BY_CLICK).then(|| Some((self.seat.clone()?, serial)))?
    }

    pub fn forget(&mut self, id: u64) {
        if self.over.is_some_and(|over| over.id == id) {
            self.over = None;
        }
        if self.asking.as_ref().is_some_and(|asking| asking.id == id) {
            self.asking = None;
        }
        if self.said_focus == Some(id) {
            self.said_focus = None;
        }
    }

    fn question(&mut self) -> u32 {
        self.questions = self.questions.wrapping_add(1);
        self.questions
    }
}
