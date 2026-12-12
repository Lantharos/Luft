//! Menus, tooltips and drop-down lists, placed where Windows put them
//! relative to the window they opened from.

use luft_machines::seamless::Surface;
use smithay_client_toolkit::shell::xdg::popup::Popup as XdgPopup;
use smithay_client_toolkit::shell::xdg::{XdgPositioner, XdgSurface};
use wayland_protocols::xdg::shell::client::xdg_positioner::{
    Anchor, ConstraintAdjustment, Gravity,
};

use super::Role;
use crate::state::Seamless;

pub struct Popup {
    pub popup: XdgPopup,
    pub grabbing: bool,
    placed: u32,
}

fn positioner(
    state: &Seamless,
    surface: &Surface,
    parent: &Surface,
    size: (u32, u32),
) -> Option<XdgPositioner> {
    let positioner = XdgPositioner::new(&state.xdg).ok()?;
    let to_logical = |pixels: i32| (f64::from(pixels) / state.scale).round() as i32;
    positioner.set_size(state.to_logical(size.0), state.to_logical(size.1));
    positioner.set_anchor_rect(
        to_logical(surface.x - parent.x),
        to_logical(surface.y - parent.y),
        1,
        1,
    );
    positioner.set_anchor(Anchor::TopLeft);
    positioner.set_gravity(Gravity::BottomRight);
    positioner
        .set_constraint_adjustment(ConstraintAdjustment::SlideX | ConstraintAdjustment::SlideY);
    Some(positioner)
}

pub fn make(state: &Seamless, surface: &Surface, parent: u64) -> Option<Popup> {
    let parent = &state.shown[&parent];
    let parent_surface = match &parent.role {
        Role::Toplevel(toplevel) => toplevel.window.xdg_surface().clone(),
        Role::Popup(popup) => popup.popup.xdg_surface().clone(),
    };
    let positioner = positioner(
        state,
        surface,
        &parent.surface,
        (surface.width, surface.height),
    )?;
    let content = state.compositor.create_surface(&state.qh);
    let popup = XdgPopup::from_surface(
        Some(&parent_surface),
        &positioner,
        &state.qh,
        content,
        &state.xdg,
    )
    .ok()?;
    let grab = state.input.grab();
    if let Some((seat, serial)) = &grab {
        popup.xdg_popup().grab(seat, *serial);
    }
    Some(Popup {
        popup,
        grabbing: grab.is_some(),
        placed: 0,
    })
}

pub fn changed(state: &mut Seamless, id: u64, before: &Surface) {
    let now = &state.shown[&id].surface;
    if (now.x, now.y) != (before.x, before.y) {
        place(state, id);
        state.commit(id);
    }
}

/// Moves a popup to where Windows has it now, at its last picture's size.
pub fn place(state: &mut Seamless, id: u64) {
    let shown = &state.shown[&id];
    let Some(parent) = shown
        .surface
        .parent
        .and_then(|parent| state.shown.get(&parent))
    else {
        return;
    };
    let Some(positioner) = positioner(state, &shown.surface, &parent.surface, shown.size) else {
        return;
    };
    let Some(shown) = state.shown.get_mut(&id) else {
        return;
    };
    if let Role::Popup(popup) = &mut shown.role {
        popup.placed += 1;
        popup.popup.reposition(&positioner, popup.placed);
    }
}
