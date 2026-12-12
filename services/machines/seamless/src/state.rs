//! Everything the helper knows: the desktop's globals, the guest's windows
//! and where input and focus are.

use std::collections::HashMap;
use std::os::fd::{AsFd, OwnedFd};

use anyhow::{Context, Result};
use luft_machines::seamless::FromHost;
use smithay_client_toolkit::activation::ActivationState;
use smithay_client_toolkit::compositor::CompositorState;
use smithay_client_toolkit::data_device_manager::DataDeviceManagerState;
use smithay_client_toolkit::output::OutputState;
use smithay_client_toolkit::reexports::calloop::LoopHandle;
use smithay_client_toolkit::registry::RegistryState;
use smithay_client_toolkit::seat::SeatState;
use smithay_client_toolkit::shell::xdg::XdgShell;
use smithay_client_toolkit::shm::Shm;
use smithay_client_toolkit::subcompositor::SubcompositorState;
use wayland_client::QueueHandle;
use wayland_client::backend::ObjectId;
use wayland_client::globals::GlobalList;
use wayland_client::protocol::wl_shm_pool::WlShmPool;

use crate::clipboard::Clipboard;
use crate::guest::Guest;
use crate::input::Input;
use crate::protocols::{Protocols, Silent};
use crate::windows::Shown;

pub struct Seamless {
    pub machine: String,
    pub guest: Guest,
    pub qh: QueueHandle<Self>,
    pub events: LoopHandle<'static, Self>,
    pub registry: RegistryState,
    pub seats: SeatState,
    pub outputs: OutputState,
    pub compositor: CompositorState,
    pub subcompositor: SubcompositorState,
    pub xdg: XdgShell,
    pub shm: Shm,
    pub activation: Option<ActivationState>,
    pub data_devices: DataDeviceManagerState,
    pub protocols: Protocols,
    /// The guest's shared memory, where every picture of a window lies.
    pub pool: WlShmPool,
    pub shown: HashMap<u64, Shown>,
    /// Which window each of the surfaces showing the guest's windows is part of.
    pub surfaces: HashMap<ObjectId, u64>,
    /// Desktop pixels per logical pixel.
    pub scale: f64,
    /// The scale Windows draws at, in percent, once it said.
    pub guest_scale: Option<u32>,
    pub input: Input,
    pub clipboard: Clipboard,
}

impl Seamless {
    pub fn new(
        machine: String,
        guest: Guest,
        memory: &OwnedFd,
        globals: &GlobalList,
        qh: QueueHandle<Self>,
        events: LoopHandle<'static, Self>,
    ) -> Result<Self> {
        let compositor =
            CompositorState::bind(globals, &qh).context("The desktop has no compositor")?;
        let subcompositor =
            SubcompositorState::bind(compositor.wl_compositor().clone(), globals, &qh)
                .context("The desktop can't nest surfaces")?;
        let shm = Shm::bind(globals, &qh).context("The desktop can't share memory")?;
        let size = rustix::fs::fstat(memory)?.st_size;
        let pool = shm.wl_shm().create_pool(
            memory.as_fd(),
            i32::try_from(size).context("The shared memory is too big")?,
            &qh,
            Silent,
        );
        Ok(Self {
            machine,
            guest,
            registry: RegistryState::new(globals),
            seats: SeatState::new(globals, &qh),
            outputs: OutputState::new(globals, &qh),
            xdg: XdgShell::bind(globals, &qh).context("The desktop has no windows")?,
            activation: ActivationState::bind(globals, &qh).ok(),
            data_devices: DataDeviceManagerState::bind(globals, &qh)
                .context("The desktop has no clipboard")?,
            protocols: Protocols::bind(globals, &qh)?,
            compositor,
            subcompositor,
            shm,
            pool,
            shown: HashMap::new(),
            surfaces: HashMap::new(),
            scale: 1.0,
            guest_scale: None,
            input: Input::default(),
            clipboard: Clipboard::default(),
            qh,
            events,
        })
    }

    pub fn say(&mut self, message: &FromHost) {
        self.guest.say(message);
    }

    pub fn window_of(&self, surface: &ObjectId) -> Option<u64> {
        self.surfaces.get(surface).copied()
    }

    /// Guest pixels for logical ones.
    pub fn to_guest(&self, logical: f64) -> f64 {
        logical * self.scale
    }

    /// Logical pixels for guest ones, never less than one.
    pub fn to_logical(&self, pixels: u32) -> i32 {
        ((f64::from(pixels) / self.scale).round() as i32).max(1)
    }

    pub fn scale_changed(&mut self, scale: f64) {
        if (scale - self.scale).abs() < f64::EPSILON {
            return;
        }
        self.scale = scale;
        self.match_guest_scale();
        let ids: Vec<u64> = self.shown.keys().copied().collect();
        for id in ids {
            self.resized(id);
            self.commit(id);
        }
    }

    pub fn guest_scale_changed(&mut self, percent: u32) {
        self.guest_scale = Some(percent);
        self.match_guest_scale();
    }

    /// Has Windows draw at the size the desktop shows its windows at.
    fn match_guest_scale(&mut self) {
        let percent = ((self.scale * 4.0).round() * 25.0) as u32;
        if self.guest_scale.is_some_and(|scale| scale != percent) {
            self.guest_scale = Some(percent);
            self.say(&FromHost::Scale { percent });
        }
    }
}
