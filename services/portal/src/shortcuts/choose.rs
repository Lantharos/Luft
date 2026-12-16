use std::collections::HashSet;

use gio::glib::Variant;

use super::accelerators::{canonical, claimable, from_trigger};
use super::store::{AppShortcuts, Stored};
use crate::portal::{Results, option};

pub type Requested = Vec<(String, Results)>;

fn preferred(options: &Results) -> Vec<String> {
    let Some(trigger) = options.get("preferred_trigger") else {
        return Vec::new();
    };
    trigger
        .get::<String>()
        .map(|one| vec![one])
        .or_else(|| trigger.get::<Vec<String>>())
        .unwrap_or_default()
        .iter()
        .filter(|trigger| !trigger.is_empty())
        .map(|trigger| from_trigger(trigger))
        .collect()
}

pub fn choose(
    stored: &AppShortcuts,
    requested: &Requested,
    mut unavailable: HashSet<String>,
) -> AppShortcuts {
    unavailable.extend(
        stored
            .values()
            .flat_map(|shortcut| shortcut.shortcuts.iter().map(|taken| canonical(taken))),
    );
    let mut bound = stored.clone();
    for (id, options) in requested {
        let known = stored.get(id);
        let description = option::<String>(options, "description")
            .or_else(|| known.map(|known| known.description.clone()))
            .unwrap_or_else(|| id.clone());
        if let Some(known) = known.filter(|known| !known.shortcuts.is_empty() || known.chosen) {
            bound.insert(
                id.clone(),
                Stored {
                    description,
                    ..known.clone()
                },
            );
            continue;
        }
        let accepted: Vec<String> = preferred(options)
            .into_iter()
            .filter(|accelerator| {
                claimable(accelerator) && !unavailable.contains(&canonical(accelerator))
            })
            .collect();
        unavailable.extend(accepted.iter().map(|accelerator| canonical(accelerator)));
        bound.insert(
            id.clone(),
            Stored {
                description,
                shortcuts: accepted,
                chosen: false,
            },
        );
    }
    bound
}

pub fn newly_bound(
    stored: &AppShortcuts,
    proposed: &AppShortcuts,
    requested: &Requested,
) -> Vec<Stored> {
    requested
        .iter()
        .filter(|(id, _)| {
            stored
                .get(id)
                .is_none_or(|known| known.shortcuts.is_empty())
        })
        .filter_map(|(id, _)| proposed.get(id))
        .filter(|shortcut| !shortcut.shortcuts.is_empty())
        .cloned()
        .collect()
}

pub fn described(ids: &[String], shortcuts: &AppShortcuts) -> Vec<(String, Results)> {
    ids.iter()
        .filter_map(|id| {
            let shortcut = shortcuts.get(id)?;
            let mut options = Results::from([(
                "description".to_owned(),
                Variant::from(shortcut.description.as_str()),
            )]);
            if !shortcut.shortcuts.is_empty() {
                options.insert(
                    "trigger_description".into(),
                    Variant::from(super::accelerators::alternatives(&shortcut.shortcuts).as_str()),
                );
            }
            Some((id.clone(), options))
        })
        .collect()
}
