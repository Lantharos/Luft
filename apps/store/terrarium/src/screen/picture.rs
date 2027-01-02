//! The machine's pictures and cursor on their way to the window.

use crate::display::{Canvas, Dmabuf, Frame, Plane, Rect, drm_format, opaque, premultiplied_rgba};
use adler::Image;
use adler::screen::{
    Region, ScreenBuffer, ScreenChange, ScreenCursor, ScreenMemory, ScreenPicture, ScreenPlane,
};

use super::{POINTER, Pointer, SCREEN, Session, Size};

/// The frame with the pointer of a machine that moves it itself.
const CURSOR: &str = "cursor";

/// How the window has the machine's screen.
pub(super) enum Picture {
    Shared,
    Copied { canvas: Canvas, format: u32 },
}

impl Session {
    pub(super) fn frame(&mut self, frame: Frame) {
        let replaced = std::mem::replace(&mut self.replaced, matches!(frame, Frame::Dmabuf(_)));
        match frame {
            Frame::Disabled if replaced => {}
            Frame::Dmabuf(dmabuf) => self.show(shared(dmabuf), Picture::Shared),
            Frame::Mapped {
                fd,
                offset,
                width,
                height,
                stride,
                format,
            } => {
                if let Some(fourcc) = drm_format(format) {
                    let memory = ScreenMemory::Shared(ScreenPlane {
                        fd: fd.into(),
                        offset,
                        stride,
                    });
                    let picture = ScreenPicture {
                        width,
                        height,
                        fourcc,
                        bottom_up: false,
                        memory,
                    };
                    self.show(picture, Picture::Shared);
                }
            }
            Frame::Pixels {
                width,
                height,
                stride,
                format,
                data,
            } => {
                if let Err(error) = self.copy((width, height), stride, format, &data) {
                    eprintln!("Terrarium couldn't keep the machine's screen: {error}");
                }
            }
            Frame::PixelsChanged { rect, stride, data } => {
                if let Some(Picture::Copied { canvas, .. }) = &mut self.picture {
                    canvas.draw(rect, stride, &data);
                    self.changed(rect);
                }
            }
            Frame::Changed { rect, drawn } => {
                self.let_draw();
                self.drawn = drawn;
                self.changed(rect);
            }
            Frame::Disabled => {
                self.picture = None;
                self.change(ScreenChange::Shown(None));
            }
            Frame::Cursor {
                width,
                height,
                hot_x,
                hot_y,
                data,
            } => {
                let side = |length: i32| u32::try_from(length).ok().filter(|&length| length > 0);
                self.cursor = side(width).zip(side(height)).and_then(|(width, height)| {
                    let pixels = data.get(..width as usize * height as usize * 4)?;
                    Some(ScreenCursor {
                        width,
                        height,
                        hotspot: (hot_x, hot_y),
                        premultiplied_rgba: premultiplied_rgba(pixels),
                    })
                });
                if !self.absolute
                    && let Some(cursor) = &self.cursor
                {
                    let image = Image::from_premultiplied(
                        cursor.width,
                        cursor.height,
                        cursor.premultiplied_rgba.clone(),
                    );
                    self.app.frame(CURSOR, Some(image));
                }
                self.show_cursor();
            }
            Frame::Pointer { x, y, shown } => {
                self.pointer = Some((x, y));
                if !self.absolute || shown != self.pointer_shown {
                    self.pointer_shown = shown;
                    self.show_cursor();
                }
            }
        }
    }

    /// Makes the pointer over the screen the machine's own, or draws it into the screen when the
    /// machine moves it itself.
    pub(super) fn show_cursor(&self) {
        let cursor = self.cursor.as_ref().filter(|_| self.pointer_shown);
        if self.absolute {
            self.app.send(&POINTER, &None);
            if cursor.is_some() || !self.pointer_shown {
                self.change(ScreenChange::Cursor(cursor.cloned()));
            }
            return;
        }
        let pointer = cursor.zip(self.pointer).map(|(cursor, (x, y))| Pointer {
            x: x - cursor.hotspot.0,
            y: y - cursor.hotspot.1,
            width: cursor.width,
            height: cursor.height,
        });
        self.app.send(&POINTER, &pointer);
    }

    fn show(&mut self, picture: ScreenPicture, kept: Picture) {
        let (width, height) = (picture.width, picture.height);
        self.picture = Some(kept);
        self.damage = None;
        self.waiting = self.visible;
        self.change(ScreenChange::Shown(Some(ScreenBuffer::new(picture))));
        if self.size != (width, height) {
            self.size = (width, height);
            self.app.send(&SCREEN, &Some(Size { width, height }));
        }
    }

    fn copy(
        &mut self,
        (width, height): (u32, u32),
        stride: u32,
        format: u32,
        data: &[u8],
    ) -> std::io::Result<()> {
        let Some(format) = drm_format(format) else {
            return Ok(());
        };
        let whole = Rect {
            x: 0,
            y: 0,
            width: width as i32,
            height: height as i32,
        };
        if let Some(Picture::Copied {
            canvas,
            format: shown,
        }) = &mut self.picture
            && canvas.fits(width, height)
            && *shown == format
        {
            canvas.draw(whole, stride, data);
            self.changed(whole);
            return Ok(());
        }
        let mut canvas = Canvas::new(width, height)?;
        canvas.draw(whole, stride, data);
        let picture = ScreenPicture {
            width,
            height,
            fourcc: format,
            bottom_up: false,
            memory: ScreenMemory::Shared(ScreenPlane {
                fd: canvas.memory()?,
                offset: 0,
                stride: canvas.stride(),
            }),
        };
        self.show(picture, Picture::Copied { canvas, format });
        Ok(())
    }

    fn changed(&mut self, rect: Rect) {
        let region = Region::new(rect.x, rect.y, rect.width, rect.height);
        self.damage = Some(match self.damage {
            Some(damage) => damage.union(region),
            None => region,
        });
    }

    /// Shows what changed once the last picture is on the screen. Without a window to show it in,
    /// the machine draws on straight away.
    pub(super) fn present(&mut self) {
        if !self.visible || self.picture.is_none() {
            self.let_draw();
        } else if !self.waiting
            && let Some(damage) = self.damage.take()
        {
            self.waiting = true;
            self.change(ScreenChange::Drawn(damage));
        }
    }
}

fn shared(dmabuf: Dmabuf) -> ScreenPicture {
    let planes = dmabuf
        .planes
        .into_iter()
        .map(|Plane { fd, offset, stride }| ScreenPlane {
            fd: fd.into(),
            offset,
            stride,
        })
        .collect();
    ScreenPicture {
        width: dmabuf.width,
        height: dmabuf.height,
        fourcc: opaque(dmabuf.fourcc),
        bottom_up: dmabuf.y_inverted,
        memory: ScreenMemory::Dmabuf {
            modifier: dmabuf.modifier,
            planes,
        },
    }
}
