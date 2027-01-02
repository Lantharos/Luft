use std::collections::HashSet;

use luft_software::apps::flatpak;
use schelf_core::catalog::flathub;
use schelf_core::store::catalog::Origin;

use super::{Candidate, Kind, store};

const CONSOLE: &str = "console-application";

pub fn kind(app: &flathub::App) -> Kind {
    if app.kind == CONSOLE {
        Kind::Command
    } else {
        Kind::Desktop
    }
}

fn installed() -> HashSet<String> {
    flatpak::installed()
        .unwrap_or_default()
        .into_iter()
        .filter(|item| !item.runtime)
        .map(|item| item.id)
        .collect()
}

pub fn search(query: &str) -> Result<Vec<Candidate>, String> {
    store::search_in(query, Origin::Flathub, &installed())
}

pub fn find(name: &str) -> Result<Vec<Candidate>, String> {
    store::find_in(name, Origin::Flathub, &installed())
}
