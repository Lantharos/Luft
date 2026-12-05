use std::collections::BTreeMap;

use gio::prelude::*;
use luft_i18n::t;
use serde_json::Value;

use super::keys::Group;
use crate::L10N;
use crate::gsettings::value::{from_json, to_json};

pub type Values = BTreeMap<String, BTreeMap<String, Value>>;

pub struct Source {
    schemas: gio::SettingsSchemaSource,
    backend: Option<gio::SettingsBackend>,
}

impl Source {
    pub fn system() -> Result<Self, String> {
        Ok(Self {
            schemas: gio::SettingsSchemaSource::default()
                .ok_or_else(|| t!(L10N, "desktop-gsettings-none-installed"))?,
            backend: None,
        })
    }

    #[cfg(test)]
    pub fn new(schemas: gio::SettingsSchemaSource, backend: gio::SettingsBackend) -> Self {
        Self {
            schemas,
            backend: Some(backend),
        }
    }

    fn open(&self, schema: &str) -> Option<(gio::Settings, gio::SettingsSchema)> {
        let found = self.schemas.lookup(schema, true)?;
        let settings = gio::Settings::new_full(&found, self.backend.as_ref(), None);
        Some((settings, found))
    }

    pub fn capture(&self, groups: &[Group]) -> Values {
        groups
            .iter()
            .filter_map(|group| {
                let (settings, schema) = self.open(group.schema)?;
                let values = known(group, &schema)
                    .map(|key| (key.to_owned(), to_json(&settings.value(key))))
                    .collect();
                Some((group.schema.to_owned(), values))
            })
            .collect()
    }

    pub fn resolve(&self, groups: &[Group], values: &Values) -> Values {
        groups
            .iter()
            .filter_map(|group| {
                let schema = self.schemas.lookup(group.schema, true)?;
                let given = values.get(group.schema);
                let resolved = known(group, &schema)
                    .map(|key| {
                        let setting = schema.key(key);
                        let value = given
                            .and_then(|given| given.get(key))
                            .and_then(|value| from_json(value, &setting.value_type()).ok())
                            .unwrap_or_else(|| setting.default_value());
                        (key.to_owned(), to_json(&value))
                    })
                    .collect();
                Some((group.schema.to_owned(), resolved))
            })
            .collect()
    }

    pub fn apply(&self, groups: &[Group], values: &Values) -> Result<(), String> {
        for group in groups {
            let Some((settings, schema)) = self.open(group.schema) else {
                continue;
            };
            let given = values.get(group.schema);
            settings.delay();
            for key in known(group, &schema) {
                match given.and_then(|given| given.get(key)) {
                    Some(value) => {
                        let variant = from_json(value, &schema.key(key).value_type())?;
                        settings
                            .set_value(key, &variant)
                            .map_err(|error| format!("{key}: {error}"))?;
                    }
                    None => settings.reset(key),
                }
            }
            settings.apply();
        }
        gio::Settings::sync();
        Ok(())
    }
}

fn known<'a>(group: &'a Group, schema: &gio::SettingsSchema) -> impl Iterator<Item = &'a str> {
    group.keys.iter().copied().filter(|key| schema.has_key(key))
}
