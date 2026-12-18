//! The guest's cursor over its windows: a shape every desktop has when
//! Windows shows a standard one, else the picture the app drew.

use std::io::Write;
use std::os::fd::AsFd;

use base64::Engine;
use luft_machines::seamless::{Cursor, Edge};
use wayland_client::protocol::wl_buffer::WlBuffer;
use wayland_client::protocol::wl_shm::Format;
use wayland_client::protocol::wl_surface::WlSurface;
use wayland_protocols::wp::cursor_shape::v1::client::wp_cursor_shape_device_v1::Shape;
use wayland_protocols::wp::viewporter::client::wp_viewport::WpViewport;

use crate::input::Part;
use crate::protocols::Silent;
use crate::state::Seamless;

/// The surface an app's own cursor picture is shown on.
pub struct Drawn {
    surface: WlSurface,
    viewport: WpViewport,
    buffer: WlBuffer,
    hotspot: (i32, i32),
}

impl Drop for Drawn {
    fn drop(&mut self) {
        self.viewport.destroy();
        self.surface.destroy();
        self.buffer.destroy();
    }
}

fn shape(name: &str) -> Shape {
    match name {
        "text" => Shape::Text,
        "pointer" => Shape::Pointer,
        "wait" => Shape::Wait,
        "progress" => Shape::Progress,
        "crosshair" => Shape::Crosshair,
        "help" => Shape::Help,
        "not-allowed" => Shape::NotAllowed,
        "move" => Shape::Move,
        "ns-resize" => Shape::NsResize,
        "ew-resize" => Shape::EwResize,
        "nwse-resize" => Shape::NwseResize,
        "nesw-resize" => Shape::NeswResize,
        _ => Shape::Default,
    }
}

fn edge_shape(edge: Option<Edge>) -> Shape {
    match edge {
        Some(Edge::Top | Edge::Bottom) => Shape::NsResize,
        Some(Edge::Left | Edge::Right) => Shape::EwResize,
        Some(Edge::TopLeft | Edge::BottomRight) => Shape::NwseResize,
        Some(Edge::TopRight | Edge::BottomLeft) => Shape::NeswResize,
        None => Shape::Default,
    }
}

impl Seamless {
    pub fn cursor_changed(&mut self, cursor: Cursor) {
        if let Cursor::Image { .. } = &cursor {
            self.input.cursor_surface = self.draw_cursor(&cursor);
        }
        self.input.cursor = Some(cursor);
        if self
            .input
            .over
            .is_some_and(|over| over.part == Part::Content)
        {
            self.show_cursor();
        }
    }

    /// Shows the cursor that belongs where the pointer is.
    pub fn show_cursor(&self) {
        let (Some(over), Some(pointer)) = (self.input.over, self.input.pointer.as_ref()) else {
            return;
        };
        let set_shape = |shape: Shape| match &self.input.cursor_shape {
            Some(device) => device.set_shape(over.serial, shape),
            None => pointer.set_cursor(over.serial, None, 0, 0),
        };
        if over.part == Part::Margin {
            return set_shape(edge_shape(self.margin_edge(over.id, self.input.at)));
        }
        match &self.input.cursor {
            None => set_shape(Shape::Default),
            Some(Cursor::Hidden) => pointer.set_cursor(over.serial, None, 0, 0),
            Some(Cursor::Shape { name }) => set_shape(shape(name)),
            Some(Cursor::Image { .. }) => match &self.input.cursor_surface {
                Some(drawn) => pointer.set_cursor(
                    over.serial,
                    Some(&drawn.surface),
                    drawn.hotspot.0,
                    drawn.hotspot.1,
                ),
                None => set_shape(Shape::Default),
            },
        }
    }

    fn draw_cursor(&self, cursor: &Cursor) -> Option<Drawn> {
        let Cursor::Image {
            width,
            height,
            hot_x,
            hot_y,
            pixels,
        } = cursor
        else {
            return None;
        };
        if *width == 0 || *height == 0 || *width > 512 || *height > 512 {
            return None;
        }
        let expected = (*width as usize)
            .checked_mul(*height as usize)?
            .checked_mul(4)?;
        if pixels.len() > expected * 4 / 3 + 4 {
            return None;
        }
        let pixels = base64::engine::general_purpose::STANDARD
            .decode(pixels)
            .ok()?;
        if pixels.len() != expected {
            return None;
        }
        let size = i32::try_from(pixels.len()).ok()?;
        let stride = i32::try_from(width.checked_mul(4)?).ok()?;
        let memory =
            rustix::fs::memfd_create("luft-seamless-cursor", rustix::fs::MemfdFlags::CLOEXEC)
                .ok()?;
        std::fs::File::from(memory.try_clone().ok()?)
            .write_all(&pixels)
            .ok()?;
        let pool = self
            .shm
            .wl_shm()
            .create_pool(memory.as_fd(), size, &self.qh, Silent);
        let buffer = pool.create_buffer(
            0,
            *width as i32,
            *height as i32,
            stride,
            Format::Argb8888,
            &self.qh,
            Silent,
        );
        pool.destroy();
        let surface = self.compositor.create_surface(&self.qh);
        let viewport = self.protocols.viewport(&surface, &self.qh);
        viewport.set_destination(self.to_logical(*width), self.to_logical(*height));
        surface.attach(Some(&buffer), 0, 0);
        surface.damage_buffer(0, 0, *width as i32, *height as i32);
        surface.commit();
        let hotspot = (
            (f64::from(*hot_x) / self.scale).round() as i32,
            (f64::from(*hot_y) / self.scale).round() as i32,
        );
        Some(Drawn {
            surface,
            viewport,
            buffer,
            hotspot,
        })
    }
}
