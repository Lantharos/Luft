use std::collections::BTreeMap;

use gio::prelude::*;
use serde::{Deserialize, Serialize};

use crate::schemas::{self, KESTREL};

const KEY: &str = "global-shortcuts";

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Stored {
    pub description: String,
    pub shortcuts: Vec<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub chosen: bool,
}

pub type AppShortcuts = BTreeMap<String, Stored>;

pub struct Store {
    settings: Option<gio::Settings>,
}

impl Store {
    pub fn new() -> Self {
        Self {
            settings: schemas::open(KESTREL),
        }
    }

    pub fn app(&self, app_id: &str) -> AppShortcuts {
        self.all().remove(app_id).unwrap_or_default()
    }

    pub fn save(&self, app_id: &str, shortcuts: AppShortcuts) {
        let Some(settings) = &self.settings else {
            return;
        };
        let mut all = self.all();
        all.insert(app_id.to_owned(), shortcuts);
        let written = serde_json::to_string(&all).expect("shortcuts always serialize");
        if let Err(error) = settings.set_string(KEY, &written) {
            eprintln!("luft-portal: couldn't save the shortcuts of {app_id}: {error}");
        }
    }

    fn all(&self) -> BTreeMap<String, AppShortcuts> {
        self.settings
            .as_ref()
            .and_then(|settings| serde_json::from_str(&settings.string(KEY)).ok())
            .unwrap_or_default()
    }
}
