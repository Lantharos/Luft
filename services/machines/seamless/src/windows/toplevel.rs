//! A guest window as a window of the desktop. Windows draws its own title
//! bar; around it lies a transparent margin to grab for resizing, which
//! goes away while the window is maximized or tiled.

use luft_machines::seamless::{FromHost, Surface, app_id};
use smithay_client_toolkit::shell::WaylandSurface;
use smithay_client_toolkit::shell::xdg::XdgSurface;
use smithay_client_toolkit::shell::xdg::window::{Window, WindowConfigure, WindowDecorations};
use wayland_client::protocol::wl_subsurface::WlSubsurface;
use wayland_client::protocol::wl_surface::WlSurface;
use wayland_protocols::wp::viewporter::client::wp_viewport::WpViewport;

use super::Role;
use crate::state::Seamless;

const MARGIN: i32 = 8;

pub struct Toplevel {
    pub window: Window,
    pub content: WlSurface,
    placement: WlSubsurface,
    margin_area: WpViewport,
    pub margin: i32,
    pub maximized: bool,
    /// The size last asked of the guest, in its pixels.
    asked: Option<(u32, u32)>,
}

impl Drop for Toplevel {
    fn drop(&mut self) {
        self.margin_area.destroy();
        self.placement.destroy();
        self.content.destroy();
    }
}

impl Toplevel {
    /// Fits the margin and the window's geometry around content of `size`.
    pub fn lay_out(&self, size: (i32, i32)) {
        let margin = self.margin;
        self.margin_area
            .set_destination(size.0 + 2 * margin, size.1 + 2 * margin);
        self.placement.set_position(margin, margin);
        self.window
            .xdg_surface()
            .set_window_geometry(margin, margin, size.0, size.1);
    }

    pub fn toggle_maximized(&self) {
        if self.maximized {
            self.window.unset_maximized();
        } else {
            self.window.set_maximized();
        }
    }
}

pub fn make(state: &Seamless, surface: &Surface, parent: Option<u64>) -> Toplevel {
    let root = state.compositor.create_surface(&state.qh);
    let window = state
        .xdg
        .create_window(root.clone(), WindowDecorations::RequestClient, &state.qh);
    window.set_title(surface.title.clone());
    window.set_app_id(app_id(&state.machine, surface.app.as_deref()));
    if let Some(parent) = parent
        .and_then(|parent| state.shown.get(&parent))
        .and_then(super::Shown::toplevel)
    {
        window.set_parent(Some(&parent.window));
    }
    let (placement, content) = state
        .subcompositor
        .create_subsurface(root.clone(), &state.qh);
    if surface.minimized {
        window.set_minimized();
    }
    Toplevel {
        margin_area: state.protocols.viewport(&root, &state.qh),
        window,
        content,
        placement,
        margin: MARGIN,
        maximized: false,
        asked: None,
    }
}

pub fn changed(state: &mut Seamless, id: u64, before: &Surface) {
    let shown = &state.shown[&id];
    let Role::Toplevel(toplevel) = &shown.role else {
        return;
    };
    let now = &shown.surface;
    if now.title != before.title {
        toplevel.window.set_title(now.title.clone());
    }
    if now.minimized && !before.minimized {
        toplevel.window.set_minimized();
    }
    if !now.minimized && before.minimized {
        state.activate(id);
    }
}

/// The desktop sized or tiled the window: Windows follows.
pub fn configure(state: &mut Seamless, id: u64, configure: &WindowConfigure) {
    let to_guest =
        |logical: std::num::NonZeroU32| state.to_guest(f64::from(logical.get())).round() as u32;
    let wanted = match configure.new_size {
        (Some(width), Some(height)) => Some((to_guest(width), to_guest(height))),
        _ => None,
    };
    let Some(shown) = state.shown.get_mut(&id) else {
        return;
    };
    let size = shown.size;
    let Role::Toplevel(toplevel) = &mut shown.role else {
        return;
    };
    toplevel.maximized = configure.is_maximized();
    let edge_to_edge =
        configure.is_maximized() || configure.is_fullscreen() || configure.is_tiled();
    toplevel.margin = if edge_to_edge { 0 } else { MARGIN };
    if !shown.ready {
        toplevel
            .window
            .wl_surface()
            .attach(Some(&state.protocols.transparent), 0, 0);
    }
    let resize = wanted.filter(|wanted| *wanted != size && Some(*wanted) != toplevel.asked);
    if let Some((width, height)) = resize {
        toplevel.asked = Some((width, height));
        state.say(&FromHost::Resize { id, width, height });
    }
    state.resized(id);
    state.commit(id);
    state.configured(id);
}
