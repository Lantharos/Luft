//! What wakes a shown machine: its pictures, the window's keyboard and pointer, and the room it has.

use std::time::Duration;

use adler::screen::{ScreenChange, ScreenEvent};
use futures_util::StreamExt;
use tokio::time::{Instant, sleep_until};

use super::{Room, Session, View, Wake, change};

const SETTLES_IN: Duration = Duration::from_millis(250);
/// Systems are hard to use on a smaller screen, so a smaller window shows one this size shrunk.
const SMALLEST: (f32, f32) = (1024.0, 640.0);
const MILLIMETRES_PER_INCH: f32 = 25.4;
const DPI: f32 = 96.0;

impl Session {
    pub(super) async fn wake(&mut self) -> Wake {
        loop {
            return tokio::select! {
                Some(frame) = self.incoming.recv() => Wake::Frame(frame),
                () = sleep_until(self.fit_at.unwrap_or_else(Instant::now)), if self.fit_at.is_some() => Wake::Fit,
                Some(_) = self.absolutes.next() => Wake::AbsoluteChanged,
                message = self.bus.next() => match message {
                    Some(Ok(_)) => continue,
                    _ => Wake::Ended,
                },
            };
        }
    }

    pub(super) async fn woke(&mut self, wake: Wake, view: &View) -> zbus::Result<bool> {
        match wake {
            Wake::Frame(frame) => {
                self.frame(frame);
                self.present();
            }
            Wake::Fit => {
                self.fit_at = None;
                if let Some(room) = view.room {
                    self.fit(room).await;
                }
            }
            Wake::AbsoluteChanged => {
                self.absolute = self.display.mouse.is_absolute().await.unwrap_or(true);
                self.change(ScreenChange::Moves(!self.absolute));
                self.show_cursor();
            }
            Wake::Ended => return Ok(false),
        }
        Ok(true)
    }

    pub(super) async fn event(&mut self, event: ScreenEvent) -> zbus::Result<()> {
        match event {
            ScreenEvent::Room { .. } => self.fit_at = Some(Instant::now() + SETTLES_IN),
            ScreenEvent::Visible(visible) => self.see(visible).await?,
            ScreenEvent::Presented => {
                self.waiting = false;
                self.let_draw();
                self.present();
            }
            ScreenEvent::Held(true) => {}
            ScreenEvent::Held(false) => self.input.release_all().await?,
            ScreenEvent::Key { code, pressed } => {
                if self.input.key(code, pressed).await? {
                    self.change(ScreenChange::LetGo);
                }
            }
            ScreenEvent::Moved(to) => self.input.moved_to(to).await?,
            ScreenEvent::MovedBy(by) => self.input.moved_by(by).await?,
            ScreenEvent::Button { code, pressed } => self.input.button(code, pressed).await?,
            ScreenEvent::Scrolled(by) => self.input.scroll(by).await?,
        }
        Ok(())
    }

    pub(super) fn change(&self, to: ScreenChange) {
        change(&self.app, to);
    }

    /// Listens to the machine only while its screen can be seen, so a hidden window costs it
    /// nothing.
    pub(super) async fn see(&mut self, visible: bool) -> zbus::Result<()> {
        self.visible = visible;
        if !visible {
            self.listener = None;
            self.damage = None;
            self.waiting = false;
            self.let_draw();
        } else if self.listener.is_none() {
            self.listener = Some(self.display.listen(self.frames.clone()).await?);
        }
        Ok(())
    }

    pub(super) fn let_draw(&mut self) {
        if let Some(drawn) = self.drawn.take() {
            let _ = drawn.send(());
        }
    }

    /// Asks the machine's system for a screen in the shape of the room it has.
    async fn fit(
        &self,
        Room {
            width,
            height,
            scale,
        }: Room,
    ) {
        let grown = (SMALLEST.0 / width as f32)
            .max(SMALLEST.1 / height as f32)
            .max(1.0);
        let even = |pixels: u32| (pixels as f32 * grown).round() as u32 & !1;
        let (width, height) = (even(width), even(height));
        let millimetres = |pixels: u32| (pixels as f32 / scale / DPI * MILLIMETRES_PER_INCH) as u16;
        let asked = self
            .display
            .console
            .set_ui_info(millimetres(width), millimetres(height), 0, 0, width, height)
            .await;
        if let Err(error) = asked {
            eprintln!("Terrarium couldn't ask the machine to fit the window: {error}");
        }
    }
}
