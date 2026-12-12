//! Globals beyond what the toolkit wraps: scaling, viewports, the
//! transparent pixel the resize margins are made of, and cursor shapes.

use anyhow::{Context, Result};
use smithay_client_toolkit::dispatch2::Dispatch2;
use wayland_client::globals::GlobalList;
use wayland_client::protocol::wl_buffer::WlBuffer;
use wayland_client::protocol::wl_surface::WlSurface;
use wayland_client::{Connection, Proxy, QueueHandle};
use wayland_protocols::wp::cursor_shape::v1::client::wp_cursor_shape_manager_v1::WpCursorShapeManagerV1;
use wayland_protocols::wp::fractional_scale::v1::client::wp_fractional_scale_manager_v1::WpFractionalScaleManagerV1;
use wayland_protocols::wp::fractional_scale::v1::client::wp_fractional_scale_v1::{
    self, WpFractionalScaleV1,
};
use wayland_protocols::wp::single_pixel_buffer::v1::client::wp_single_pixel_buffer_manager_v1::WpSinglePixelBufferManagerV1;
use wayland_protocols::wp::viewporter::client::wp_viewport::WpViewport;
use wayland_protocols::wp::viewporter::client::wp_viewporter::WpViewporter;

use crate::state::Seamless;

/// User data for objects whose events don't matter here.
pub struct Silent;

impl<I: Proxy> Dispatch2<I, Seamless> for Silent {
    fn event(
        &self,
        _: &mut Seamless,
        _: &I,
        _: I::Event,
        _: &Connection,
        _: &QueueHandle<Seamless>,
    ) {
    }
}

/// The desktop's scale for a window's surface, which all windows share.
pub struct Scaling;

impl Dispatch2<WpFractionalScaleV1, Seamless> for Scaling {
    fn event(
        &self,
        state: &mut Seamless,
        _: &WpFractionalScaleV1,
        event: wp_fractional_scale_v1::Event,
        _: &Connection,
        _: &QueueHandle<Seamless>,
    ) {
        if let wp_fractional_scale_v1::Event::PreferredScale { scale } = event {
            state.scale_changed(f64::from(scale) / 120.0);
        }
    }
}

pub struct Protocols {
    viewporter: WpViewporter,
    fractional: WpFractionalScaleManagerV1,
    /// A transparent pixel, stretched under every window as its resize margin.
    pub transparent: WlBuffer,
    pub cursor_shapes: Option<WpCursorShapeManagerV1>,
}

impl Protocols {
    pub fn bind(globals: &GlobalList, qh: &QueueHandle<Seamless>) -> Result<Self> {
        Ok(Self {
            viewporter: globals
                .bind(qh, 1..=1, Silent)
                .context("The desktop can't size surfaces")?,
            fractional: globals
                .bind(qh, 1..=1, Silent)
                .context("The desktop can't scale surfaces")?,
            transparent: globals
                .bind::<WpSinglePixelBufferManagerV1, _, _>(qh, 1..=1, Silent)
                .context("The desktop can't make single pixel buffers")?
                .create_u32_rgba_buffer(0, 0, 0, 0, qh, Silent),
            cursor_shapes: globals.bind(qh, 1..=1, Silent).ok(),
        })
    }

    pub fn viewport(&self, surface: &WlSurface, qh: &QueueHandle<Seamless>) -> WpViewport {
        self.viewporter.get_viewport(surface, qh, Silent)
    }

    pub fn follow_scale(
        &self,
        surface: &WlSurface,
        qh: &QueueHandle<Seamless>,
    ) -> WpFractionalScaleV1 {
        self.fractional.get_fractional_scale(surface, qh, Scaling)
    }
}
