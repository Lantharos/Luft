use std::collections::BTreeMap;

use gio::glib::Variant;
use gio::prelude::*;
use luft_i18n::t;
use serde_json::Value;

use super::keys::{Group, Key};
use crate::L10N;
use crate::gsettings::value::{from_json, to_json};

pub type Values = BTreeMap<String, BTreeMap<String, Value>>;

type Targets<'a> = Vec<(&'a str, Option<Variant>)>;

pub struct Source {
    schemas: gio::SettingsSchemaSource,
}

impl Source {
    pub fn system() -> Result<Self, String> {
        Ok(Self {
            schemas: gio::SettingsSchemaSource::default()
                .ok_or_else(|| t!(L10N, "desktop-gsettings-none-installed"))?,
        })
    }

    pub(super) fn open(&self, schema: &str) -> Option<(gio::Settings, gio::SettingsSchema)> {
        let found = self.schemas.lookup(schema, true)?;
        let settings = gio::Settings::new_full(&found, gio::SettingsBackend::NONE, None);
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

    pub fn resolve(
        &self,
        groups: &[Group],
        values: &Values,
        left: &[Key],
    ) -> Result<Values, String> {
        groups
            .iter()
            .filter_map(|group| {
                let schema = self.schemas.lookup(group.schema, true)?;
                let resolved = targets(group, &schema, values, left).map(|targets| {
                    targets
                        .into_iter()
                        .map(|(key, target)| {
                            let value = target.unwrap_or_else(|| schema.key(key).default_value());
                            (key.to_owned(), to_json(&value))
                        })
                        .collect()
                });
                Some(resolved.map(|resolved| (group.schema.to_owned(), resolved)))
            })
            .collect()
    }

    pub fn apply(&self, groups: &[Group], values: &Values, left: &[Key]) -> Result<(), String> {
        let planned = groups
            .iter()
            .filter_map(|group| {
                let (settings, schema) = self.open(group.schema)?;
                Some(targets(group, &schema, values, left).map(|targets| (settings, targets)))
            })
            .collect::<Result<Vec<_>, String>>()?;
        for (settings, targets) in &planned {
            for (key, target) in targets {
                let changed = match target {
                    Some(value) => settings.value(key) != *value,
                    None => settings.user_value(key).is_some(),
                };
                if changed && !settings.is_writable(key) {
                    return Err(t!(L10N, "desktop-themes-managed", key = *key));
                }
            }
        }
        for (settings, targets) in planned {
            settings.delay();
            for (key, target) in targets {
                match target {
                    Some(value) if settings.value(key) != value => settings
                        .set_value(key, &value)
                        .map_err(|error| format!("{key}: {error}"))?,
                    None if settings.user_value(key).is_some() => settings.reset(key),
                    _ => {}
                }
            }
            settings.apply();
        }
        gio::Settings::sync();
        Ok(())
    }
}

fn targets<'a>(
    group: &'a Group,
    schema: &gio::SettingsSchema,
    values: &Values,
    left: &[Key],
) -> Result<Targets<'a>, String> {
    let given = values.get(group.schema);
    known(group, schema)
        .filter(|key| !left.contains(&(group.schema, key)))
        .map(|key| {
            let Some(value) = given.and_then(|given| given.get(key)) else {
                return Ok((key, None));
            };
            let setting = schema.key(key);
            from_json(value, &setting.value_type())
                .ok()
                .filter(|variant| setting.range_check(variant))
                .map(|variant| (key, Some(variant)))
                .ok_or_else(|| t!(L10N, "desktop-themes-invalid", key = key))
        })
        .collect()
}

fn known<'a>(group: &'a Group, schema: &gio::SettingsSchema) -> impl Iterator<Item = &'a str> {
    group.keys.iter().copied().filter(|key| schema.has_key(key))
}
