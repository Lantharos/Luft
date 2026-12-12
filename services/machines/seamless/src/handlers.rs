//! What the desktop tells the helper, through the toolkit's handlers.

use luft_machines::seamless::FromHost;
use smithay_client_toolkit::activation::{ActivationHandler, RequestData};
use smithay_client_toolkit::compositor::CompositorHandler;
use smithay_client_toolkit::data_device_manager::WritePipe;
use smithay_client_toolkit::data_device_manager::data_device::DataDeviceHandler;
use smithay_client_toolkit::data_device_manager::data_offer::{DataOfferHandler, DragOffer};
use smithay_client_toolkit::data_device_manager::data_source::DataSourceHandler;
use smithay_client_toolkit::output::{OutputHandler, OutputState};
use smithay_client_toolkit::registry::{ProvidesRegistryState, RegistryState};
use smithay_client_toolkit::seat::{Capability, SeatHandler, SeatState};
use smithay_client_toolkit::shell::WaylandSurface;
use smithay_client_toolkit::shell::xdg::popup::{Popup, PopupConfigure, PopupHandler};
use smithay_client_toolkit::shell::xdg::window::{Window, WindowConfigure, WindowHandler};
use smithay_client_toolkit::shm::{Shm, ShmHandler};
use smithay_client_toolkit::{delegate_dispatch2, delegate_registry, registry_handlers};
use wayland_client::protocol::wl_data_device::WlDataDevice;
use wayland_client::protocol::wl_data_device_manager::DndAction;
use wayland_client::protocol::wl_data_source::WlDataSource;
use wayland_client::protocol::wl_output::{Transform, WlOutput};
use wayland_client::protocol::wl_seat::WlSeat;
use wayland_client::protocol::wl_surface::WlSurface;
use wayland_client::{Connection, Proxy, QueueHandle};

use crate::input::{KeyboardData, PointerData};
use crate::protocols::Silent;
use crate::state::Seamless;
use crate::windows::{self, Role};

impl Seamless {
    /// Brings a window to the front, as Windows did.
    pub fn activate(&mut self, id: u64) {
        let Some(activation) = &self.activation else {
            return;
        };
        if self.input.focus == Some(id) || !self.shown.contains_key(&id) {
            return;
        }
        let focused = self.input.focus.and_then(|focus| self.shown.get(&focus));
        activation.request_token(
            &self.qh,
            RequestData {
                app_id: None,
                seat_and_serial: self
                    .input
                    .seat
                    .clone()
                    .map(|seat| (seat, self.input.serial)),
                surface: focused.map(|shown| shown.root().clone()),
                udata: id,
            },
        );
    }
}

impl Seamless {
    /// Takes the first seat as the one input comes from; whether `seat` is it.
    fn adopt(&mut self, qh: &QueueHandle<Self>, seat: &WlSeat) -> bool {
        if self.input.seat.is_none() {
            self.input.data_device = Some(self.data_devices.get_data_device(qh, seat));
            self.input.seat = Some(seat.clone());
        }
        self.input.seat.as_ref() == Some(seat)
    }
}

impl ActivationHandler for Seamless {
    type RequestUdata = u64;

    fn new_token(&mut self, token: String, data: &RequestData<u64>) {
        if let (Some(activation), Some(shown)) = (&self.activation, self.shown.get(&data.udata)) {
            activation.activate::<Self>(shown.root(), token);
        }
    }
}

impl CompositorHandler for Seamless {
    fn scale_factor_changed(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlSurface,
        _: i32,
    ) {
    }

    fn transform_changed(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlSurface,
        _: Transform,
    ) {
    }

    fn frame(&mut self, _: &Connection, _: &QueueHandle<Self>, surface: &WlSurface, _: u32) {
        self.presented(surface);
    }

    fn surface_enter(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlSurface,
        _: &WlOutput,
    ) {
    }

    fn surface_leave(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlSurface,
        _: &WlOutput,
    ) {
    }
}

impl WindowHandler for Seamless {
    fn request_close(&mut self, _: &Connection, _: &QueueHandle<Self>, window: &Window) {
        if let Some(id) = self.window_of(&window.wl_surface().id()) {
            self.say(&FromHost::Close { id });
        }
    }

    fn configure(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        window: &Window,
        configure: WindowConfigure,
        _: u32,
    ) {
        if let Some(id) = self.window_of(&window.wl_surface().id()) {
            windows::configure_toplevel(self, id, &configure);
        }
    }
}

impl PopupHandler for Seamless {
    fn configure(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        popup: &Popup,
        _: PopupConfigure,
    ) {
        if let Some(id) = self.window_of(&popup.wl_surface().id()) {
            self.configured(id);
        }
    }

    fn done(&mut self, _: &Connection, _: &QueueHandle<Self>, popup: &Popup) {
        let grabbing = self
            .window_of(&popup.wl_surface().id())
            .and_then(|id| self.shown.get(&id))
            .is_some_and(|shown| matches!(&shown.role, Role::Popup(popup) if popup.grabbing));
        if grabbing && self.input.focus.is_none() {
            self.input.said_focus = None;
            self.say(&FromHost::Blur);
        }
    }
}

impl SeatHandler for Seamless {
    fn seat_state(&mut self) -> &mut SeatState {
        &mut self.seats
    }

    fn new_seat(&mut self, _: &Connection, qh: &QueueHandle<Self>, seat: WlSeat) {
        self.adopt(qh, &seat);
    }

    fn new_capability(
        &mut self,
        _: &Connection,
        qh: &QueueHandle<Self>,
        seat: WlSeat,
        capability: Capability,
    ) {
        if !self.adopt(qh, &seat) {
            return;
        }
        match capability {
            Capability::Pointer if self.input.pointer.is_none() => {
                let pointer = seat.get_pointer(qh, PointerData);
                self.input.cursor_shape = self
                    .protocols
                    .cursor_shapes
                    .as_ref()
                    .map(|shapes| shapes.get_pointer(&pointer, qh, Silent));
                self.input.pointer = Some(pointer);
            }
            Capability::Keyboard if self.input.keyboard.is_none() => {
                self.input.keyboard = Some(seat.get_keyboard(qh, KeyboardData));
            }
            _ => {}
        }
    }

    fn remove_capability(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        seat: WlSeat,
        capability: Capability,
    ) {
        if self.input.seat.as_ref() != Some(&seat) {
            return;
        }
        match capability {
            Capability::Pointer => {
                if let Some(device) = self.input.cursor_shape.take() {
                    device.destroy();
                }
                if let Some(pointer) = self.input.pointer.take() {
                    pointer.release();
                }
                self.input.over = None;
            }
            Capability::Keyboard => {
                if let Some(keyboard) = self.input.keyboard.take() {
                    keyboard.release();
                }
            }
            _ => {}
        }
    }

    fn remove_seat(&mut self, _: &Connection, _: &QueueHandle<Self>, seat: WlSeat) {
        if self.input.seat.as_ref() == Some(&seat) {
            self.input.seat = None;
            self.input.data_device = None;
        }
    }
}

impl OutputHandler for Seamless {
    fn output_state(&mut self) -> &mut OutputState {
        &mut self.outputs
    }

    fn new_output(&mut self, _: &Connection, _: &QueueHandle<Self>, _: WlOutput) {}

    fn update_output(&mut self, _: &Connection, _: &QueueHandle<Self>, _: WlOutput) {}

    fn output_destroyed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: WlOutput) {}
}

impl ShmHandler for Seamless {
    fn shm_state(&mut self) -> &mut Shm {
        &mut self.shm
    }
}

impl DataDeviceHandler for Seamless {
    fn enter(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlDataDevice,
        _: f64,
        _: f64,
        _: &WlSurface,
    ) {
    }

    fn leave(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataDevice) {}

    fn motion(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataDevice, _: f64, _: f64) {}

    fn selection(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataDevice) {
        self.read_clipboard();
    }

    fn drop_performed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataDevice) {}
}

impl DataOfferHandler for Seamless {
    fn source_actions(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &mut DragOffer,
        _: DndAction,
    ) {
    }

    fn selected_action(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &mut DragOffer,
        _: DndAction,
    ) {
    }
}

impl DataSourceHandler for Seamless {
    fn accept_mime(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlDataSource,
        _: Option<String>,
    ) {
    }

    fn send_request(
        &mut self,
        _: &Connection,
        _: &QueueHandle<Self>,
        _: &WlDataSource,
        _: String,
        pipe: WritePipe,
    ) {
        self.send_clipboard(pipe);
    }

    fn cancelled(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataSource) {
        self.clipboard_taken();
    }

    fn dnd_dropped(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataSource) {}

    fn dnd_finished(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataSource) {}

    fn action(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &WlDataSource, _: DndAction) {}
}

impl ProvidesRegistryState for Seamless {
    fn registry(&mut self) -> &mut RegistryState {
        &mut self.registry
    }

    registry_handlers![OutputState, SeatState];
}

delegate_registry!(Seamless);
delegate_dispatch2!(Seamless);
