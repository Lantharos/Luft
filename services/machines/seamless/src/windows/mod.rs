//! The guest's windows as surfaces of the desktop: toplevels with their
//! resize margins, popups beside their parents, and the pictures in them.

mod popup;
mod toplevel;

use luft_machines::seamless::{FromHost, Rect, Surface};
use smithay_client_toolkit::compositor::FrameCallbackData;
use smithay_client_toolkit::dispatch2::Dispatch2;
use smithay_client_toolkit::shell::WaylandSurface;
use wayland_client::protocol::wl_buffer::{self, WlBuffer};
use wayland_client::protocol::wl_shm::Format;
use wayland_client::protocol::wl_surface::WlSurface;
use wayland_client::{Connection, Proxy, QueueHandle};
use wayland_protocols::wp::fractional_scale::v1::client::wp_fractional_scale_v1::WpFractionalScaleV1;
use wayland_protocols::wp::viewporter::client::wp_viewport::WpViewport;

use crate::state::Seamless;
pub use popup::Popup;
pub use toplevel::{Toplevel, configure as configure_toplevel};

pub enum Role {
    Toplevel(Box<Toplevel>),
    Popup(Popup),
}

pub struct Shown {
    pub surface: Surface,
    pub role: Role,
    /// Where the window's pictures go.
    pub content: WlSurface,
    viewport: WpViewport,
    _scale: WpFractionalScaleV1,
    /// The size of the last picture, in the guest's pixels.
    pub size: (u32, u32),
    /// Whether the desktop configured it, so pictures may show.
    pub ready: bool,
    order: u64,
}

impl Drop for Shown {
    fn drop(&mut self) {
        self.viewport.destroy();
        self._scale.destroy();
    }
}

impl Shown {
    pub fn root(&self) -> &WlSurface {
        match &self.role {
            Role::Toplevel(toplevel) => toplevel.window.wl_surface(),
            Role::Popup(popup) => popup.popup.wl_surface(),
        }
    }

    pub fn toplevel(&self) -> Option<&Toplevel> {
        match &self.role {
            Role::Toplevel(toplevel) => Some(toplevel),
            Role::Popup(_) => None,
        }
    }
}

/// A picture in the guest's memory, given back when the desktop is done with it.
struct Picture {
    id: u64,
    offset: u64,
}

impl Dispatch2<WlBuffer, Seamless> for Picture {
    fn event(
        &self,
        state: &mut Seamless,
        buffer: &WlBuffer,
        event: wl_buffer::Event,
        _: &Connection,
        _: &QueueHandle<Seamless>,
    ) {
        if let wl_buffer::Event::Release = event {
            buffer.destroy();
            state.say(&FromHost::Release {
                id: self.id,
                offset: self.offset,
            });
        }
    }
}

impl Seamless {
    pub fn show(&mut self, surface: Surface) {
        if self.shown.contains_key(&surface.id) {
            return self.change(surface);
        }
        let parent = surface
            .parent
            .filter(|parent| self.shown.contains_key(parent));
        let made = match parent {
            Some(parent) if surface.popup => popup::make(self, &surface, parent).map(Role::Popup),
            _ => Some(Role::Toplevel(Box::new(toplevel::make(
                self, &surface, parent,
            )))),
        };
        let Some(role) = made else {
            return;
        };
        let (content, root) = match &role {
            Role::Toplevel(toplevel) => (
                toplevel.content.clone(),
                toplevel.window.wl_surface().clone(),
            ),
            Role::Popup(popup) => (
                popup.popup.wl_surface().clone(),
                popup.popup.wl_surface().clone(),
            ),
        };
        self.surfaces.insert(content.id(), surface.id);
        self.surfaces.insert(root.id(), surface.id);
        let order = self
            .shown
            .values()
            .map(|shown| shown.order + 1)
            .max()
            .unwrap_or(0);
        let shown = Shown {
            viewport: self.protocols.viewport(&content, &self.qh),
            _scale: self.protocols.follow_scale(&root, &self.qh),
            size: (surface.width, surface.height),
            surface,
            role,
            content,
            ready: false,
            order,
        };
        root.commit();
        self.shown.insert(shown.surface.id, shown);
    }

    pub fn change(&mut self, surface: Surface) {
        let Some(shown) = self.shown.get_mut(&surface.id) else {
            return self.show(surface);
        };
        let before = std::mem::replace(&mut shown.surface, surface);
        let id = before.id;
        match &shown.role {
            Role::Toplevel(_) => toplevel::changed(self, id, &before),
            Role::Popup(_) => popup::changed(self, id, &before),
        }
    }

    /// Takes a window away, after any popups that opened from it.
    pub fn hide(&mut self, id: u64) {
        let mut going: Vec<u64> = self
            .shown
            .keys()
            .copied()
            .filter(|other| self.descends(*other, id))
            .collect();
        going.sort_by_key(|other| std::cmp::Reverse(self.shown[other].order));
        going.push(id);
        for id in going {
            if let Some(shown) = self.shown.remove(&id) {
                self.surfaces.remove(&shown.content.id());
                self.surfaces.remove(&shown.root().id());
                self.input.forget(id);
            }
        }
    }

    fn descends(&self, mut id: u64, ancestor: u64) -> bool {
        for _ in 0..self.shown.len() {
            let Some(parent) = self.shown.get(&id).and_then(|shown| shown.surface.parent) else {
                return false;
            };
            if parent == ancestor {
                return true;
            }
            id = parent;
        }
        false
    }

    /// The desktop is ready for the window: its first picture may come.
    pub fn configured(&mut self, id: u64) {
        let Some(shown) = self.shown.get_mut(&id) else {
            return;
        };
        if !shown.ready {
            shown.ready = true;
            self.say(&FromHost::Want { id });
        }
    }

    pub fn draw(&mut self, id: u64, offset: u64, size: (u32, u32), stride: u32, damage: &[Rect]) {
        let valid_geometry = size.0 > 0
            && size.1 > 0
            && i32::try_from(offset).is_ok()
            && i32::try_from(size.0).is_ok()
            && i32::try_from(size.1).is_ok()
            && i32::try_from(stride).is_ok()
            && size
                .0
                .checked_mul(4)
                .is_some_and(|row_bytes| stride >= row_bytes)
            && u64::from(stride)
                .checked_mul(u64::from(size.1))
                .and_then(|bytes| offset.checked_add(bytes))
                .is_some_and(|end| end <= i32::MAX as u64);
        if !valid_geometry {
            return self.say(&FromHost::Release { id, offset });
        }
        let Some(shown) = self.shown.get_mut(&id).filter(|shown| shown.ready) else {
            return self.say(&FromHost::Release { id, offset });
        };
        let buffer = self.pool.create_buffer(
            offset as i32,
            size.0 as i32,
            size.1 as i32,
            stride as i32,
            Format::Argb8888,
            &self.qh,
            Picture { id, offset },
        );
        shown.content.attach(Some(&buffer), 0, 0);
        for rect in damage {
            shown
                .content
                .damage_buffer(rect.x, rect.y, rect.width, rect.height);
        }
        shown
            .content
            .frame(&self.qh, FrameCallbackData(shown.content.clone()));
        let resized = shown.size != size;
        shown.size = size;
        if resized {
            self.resized(id);
        }
        self.commit(id);
    }

    pub fn commit(&self, id: u64) {
        let Some(shown) = self.shown.get(&id) else {
            return;
        };
        shown.content.commit();
        if let Role::Toplevel(toplevel) = &shown.role {
            toplevel.window.commit();
        }
    }

    /// Sizes a window's surfaces to its last picture at the desktop's scale.
    pub fn resized(&mut self, id: u64) {
        let Some(shown) = self.shown.get(&id) else {
            return;
        };
        let size = (self.to_logical(shown.size.0), self.to_logical(shown.size.1));
        shown.viewport.set_destination(size.0, size.1);
        match &shown.role {
            Role::Toplevel(toplevel) => toplevel.lay_out(size),
            Role::Popup(_) => popup::place(self, id),
        }
    }

    /// The desktop drew the window's last picture: the next may come.
    pub fn presented(&mut self, surface: &WlSurface) {
        if let Some(id) = self.window_of(&surface.id()) {
            self.say(&FromHost::Want { id });
        }
    }
}
