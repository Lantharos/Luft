use std::collections::HashMap;
use std::path::Path;

use anyhow::{Context, Result};
use luft_i18n::t;
use serde::Deserialize;

use crate::L10N;

const GIB: u64 = 1 << 30;

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
pub struct Config {
    #[serde(default)]
    images: HashMap<String, Source>,
    #[serde(default = "smallest_system")]
    pub smallest_system: u64,
    #[serde(default)]
    pub version: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
struct Source {
    source: String,
    target: String,
    size: u64,
}

#[derive(Clone)]
pub struct Image {
    pub source: String,
    pub target: String,
    pub size: u64,
}

fn smallest_system() -> u64 {
    32 * GIB
}

impl Config {
    pub fn read(path: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path)
            .with_context(|| format!("Couldn't read {}", path.display()))?;
        toml::from_str(&text).with_context(|| format!("Couldn't parse {}", path.display()))
    }

    /// What a partition needs to hold the largest image and the version that later replaces it.
    pub fn smallest_root(&self) -> u64 {
        let sizes = self.images.values().map(|source| source.size);
        2 * sizes.max().unwrap_or_default()
    }

    fn chosen(&self, wanted: &str) -> Option<(&str, &Source)> {
        if let Some((name, source)) = self.images.get_key_value(wanted) {
            return Some((name, source));
        }
        match self.images.iter().collect::<Vec<_>>().as_slice() {
            [(name, source)] => Some((name.as_str(), *source)),
            _ => None,
        }
    }

    pub fn image(&self, wanted: &str) -> Result<Image> {
        let (_, source) = self
            .chosen(wanted)
            .with_context(|| t!(L10N, "installer-no-image", variant = wanted))?;
        Ok(Image {
            source: source.source.clone(),
            target: source.target.clone(),
            size: source.size,
        })
    }
}
