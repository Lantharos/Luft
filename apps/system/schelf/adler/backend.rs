#[path = "store/mod.rs"]
mod services;
pub use services::operations::finish;
mod windows;
pub use windows::run;

use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Manifest {
    id: String,
    kind: String,
    listing: PathBuf,
    licence: String,
}

#[derive(Deserialize, Serialize)]
struct Listing {
    #[serde(skip_serializing)]
    listed: bool,
    name: String,
    summary: String,
    description: String,
    keywords: Vec<String>,
    categories: Vec<String>,
    icon: PathBuf,
    screenshots: Vec<PathBuf>,
}

#[derive(Serialize)]
struct Product {
    id: String,
    kind: String,
    licence: String,
    #[serde(flatten)]
    listing: Listing,
}

#[derive(Serialize)]
struct Collection {
    items: Vec<Product>,
    backgrounds: PathBuf,
    packs: PathBuf,
    dock: [PathBuf; 4],
}

fn collection() -> Result<Collection, Box<dyn Error>> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()?;
    let mut items = Vec::new();
    for folder in ["apps/store", "extensions"] {
        for entry in fs::read_dir(root.join(folder))? {
            let path = entry?.path();
            let file = path.join("schelf.toml");
            if !file.is_file() {
                continue;
            }
            let manifest: Manifest = toml::from_str(&fs::read_to_string(file)?)?;
            let store = path.join(manifest.listing);
            let mut listing: Listing =
                toml::from_str(&fs::read_to_string(store.join("listing.toml"))?)?;
            if !listing.listed {
                continue;
            }
            listing.icon = store.join(listing.icon);
            for file in &mut listing.screenshots {
                *file = store.join(&*file);
            }
            items.push(Product {
                id: manifest.id,
                kind: manifest.kind,
                licence: manifest.licence,
                listing,
            });
        }
    }
    items.sort_by(|a, b| a.listing.name.cmp(&b.listing.name));
    Ok(Collection {
        items,
        backgrounds: root.join("os/image/files/usr/share/backgrounds/luft"),
        packs: root.join("extensions/strays/packs"),
        dock: ["rover", "terminal", "schelf", "settings"].map(|app| {
            root.join("apps/system")
                .join(app)
                .join("public/favicon.svg")
        }),
    })
}

pub fn start(
    out: crate::Sender,
    installer: Option<schelf_lib::native::Installing>,
    preview: bool,
) -> impl FnMut(&str, &str) + 'static {
    let store = installer.is_none();
    let mut commands = services::start(out.clone(), installer, preview);
    let load = move || match collection() {
        Ok(data) => out.send("schelf.collection", &data),
        Err(error) => {
            eprintln!("Schelf could not read the collection: {error}");
            out.send("schelf.collection", &None::<Collection>);
        }
    };
    if store {
        load();
    }
    move |topic, json| {
        if topic == "schelf.reload" {
            load();
        } else {
            commands(topic, json);
        }
    }
}
