use std::cell::RefCell;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use adler::{Channel, State, command};
use gio::File;
use gio::prelude::*;
use rover_lib::Measurement;

/// The files being measured, of which there is one lot at a time.
#[derive(Default)]
pub struct Measuring(RefCell<Arc<AtomicBool>>);

impl Measuring {
    fn stop(&self) -> Arc<AtomicBool> {
        let next = Arc::new(AtomicBool::new(false));
        self.0.replace(next.clone()).store(true, Ordering::Release);
        next
    }
}

/// Adds up how large files are with everything inside them, and says how far it is. Nothing when it
/// was stopped, or when some aren't on this computer.
#[command]
pub async fn measure(
    measuring: State<Measuring>,
    uris: Vec<String>,
    told: Channel<Measurement>,
) -> Option<Measurement> {
    let stopped = measuring.stop();
    let paths = uris
        .iter()
        .map(|uri| {
            File::for_uri(uri)
                .path()?
                .into_os_string()
                .into_string()
                .ok()
        })
        .collect::<Option<Vec<_>>>()?;
    adler::blocking(move || rover_lib::measure(&paths, &stopped, |so_far| told.send(so_far))).await
}

#[command]
pub fn stop_measuring(measuring: State<Measuring>) {
    measuring.stop();
}
