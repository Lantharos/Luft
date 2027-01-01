use std::path::Path;

use luft_app::Activation;
use serde::Serialize;

use crate::{Keyboards, layout, method};

const LINK_SCHEME: &str = "luft-keyboards:";

/// What Keyboards was opened with.
#[derive(Serialize)]
pub struct Launch {
    /// The part of a link after its scheme.
    link: Option<String>,
    opened: Vec<Opened>,
    failed: Vec<String>,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Opened {
    Layout { id: String },
    Method { id: String },
}

fn open(path: &Path) -> Result<Opened, String> {
    if method::is_method_file(path) {
        method::import_path(path).map(|stored| Opened::Method { id: stored.id })
    } else {
        layout::import_path(path).map(|layout| Opened::Layout { id: layout.id })
    }
}

impl Keyboards {
    /// Imports the files it was opened with, and says what to show.
    pub fn launch(&self, activation: Activation, done: impl FnOnce(Launch) + Send + 'static) {
        self.shelf.send(move |shelf| {
            let (links, files): (Vec<&String>, Vec<&String>) = activation
                .arguments()
                .iter()
                .partition(|argument| argument.starts_with(LINK_SCHEME));
            let mut launch = Launch {
                link: links
                    .first()
                    .and_then(|link| link.strip_prefix(LINK_SCHEME))
                    .map(str::to_owned),
                opened: Vec::new(),
                failed: Vec::new(),
            };
            for path in files.iter().filter_map(|file| activation.path(file)) {
                match open(&path) {
                    Ok(opened) => launch.opened.push(opened),
                    Err(error) => launch.failed.push(error),
                }
            }
            shelf.refresh();
            done(launch);
        });
    }
}
