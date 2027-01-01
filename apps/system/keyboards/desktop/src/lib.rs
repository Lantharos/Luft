mod characters;
mod compose;
mod engine;
mod ibus;
mod l10n;
mod launch;
mod layout;
mod library;
mod method;
mod paths;
mod requests;
mod sources;
mod typing;
mod worker;

use std::sync::Arc;

pub use ibus::serve as serve_input_methods;
pub use l10n::L10N;
pub use launch::Launch;
pub use library::Library;
pub use requests::Request;
pub use sources::{Source, watch as watch_sources};

use library::Shelf;
use typing::Typing;
use worker::Worker;

pub fn list_input_methods() -> String {
    ibus::engines(&method::list())
}

/// The layouts and input methods people made, and what Keyboards does with them.
#[derive(Clone)]
pub struct Keyboards {
    shelf: Worker<Shelf>,
    typing: Worker<Typing>,
}

impl Keyboards {
    /// Tells `listener` which layouts and input methods there are, now and whenever that changes.
    pub fn start(listener: impl Fn(&Library) + Send + Sync + 'static) -> Self {
        let listener = Arc::new(listener);
        let shelf = Worker::start("keyboards-shelf", move || Shelf::new(listener));
        shelf.send(Shelf::refresh);
        Self {
            shelf,
            typing: Worker::start("keyboards-typing", Typing::default),
        }
    }
}
