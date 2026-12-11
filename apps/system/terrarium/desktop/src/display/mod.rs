pub mod cursor;
mod input;
mod keymap;
mod pixels;
mod qemu;
mod session;

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

use luft_app::Events;
use luft_i18n::t;
use sabine::{SabineProcessHandle, WindowId};
use tokio::sync::mpsc;

use crate::l10n::L10N;
use qemu::Display;
pub use session::Fit;

struct Open {
    generation: u64,
    fits: mpsc::UnboundedSender<Fit>,
}

/// The machines' screens the app's pages show, by the native surface each
/// one is on.
#[derive(Clone, Default)]
pub struct Displays {
    process: Arc<OnceLock<SabineProcessHandle>>,
    open: Arc<Mutex<(u64, HashMap<String, Open>)>>,
}

impl Displays {
    pub fn attach(&self, process: SabineProcessHandle) {
        let _ = self.process.set(process);
    }

    /// Shows `machine` on the page's surface, until the page removes it or
    /// the machine stops.
    pub async fn open(
        &self,
        events: Events,
        window: WindowId,
        surface: u64,
        display: String,
        machine: &str,
    ) -> Result<(), String> {
        let process = self
            .process
            .get()
            .cloned()
            .ok_or_else(|| t!(L10N, "terrarium-starting"))?;
        let socket = luft_machines::client::open_display(machine)
            .await
            .map_err(|refused| refused.to_string())?;
        let screen = Display::connect(socket)
            .await
            .map_err(|error| error.to_string())?;
        let claimed = tokio::task::spawn_blocking(move || process.native_surface(window, surface))
            .await
            .map_err(|error| error.to_string())?
            .map_err(|error| error.to_string())?;
        let (fits, asked) = mpsc::unbounded_channel();
        let generation = {
            let mut open = self.open.lock().unwrap();
            open.0 += 1;
            let generation = open.0;
            open.1.insert(display.clone(), Open { generation, fits });
            generation
        };
        let displays = self.clone();
        luft_app::spawn(async move {
            session::run(display.clone(), claimed, screen, events, asked).await;
            let mut open = displays.open.lock().unwrap();
            if open
                .1
                .get(&display)
                .is_some_and(|open| open.generation == generation)
            {
                open.1.remove(&display);
            }
        });
        Ok(())
    }

    pub fn fit(&self, display: &str, fit: Fit) {
        if let Some(open) = self.open.lock().unwrap().1.get(display) {
            let _ = open.fits.send(fit);
        }
    }
}
