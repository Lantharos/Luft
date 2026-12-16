use std::collections::{BTreeSet, HashSet};

use gio::prelude::*;
use luft_i18n::t;

use crate::{L10N, schemas};

const CUSTOM_KEYBINDINGS: &str = "custom-keybindings";
const CUSTOM_KEYBINDING: &str = "com.lantharos.kestrel.custom-keybinding";
const KEYBINDING_SCHEMAS: [&str; 5] = [
    "org.gnome.desktop.wm.keybindings",
    "com.lantharos.kestrel.keybindings",
    "org.gnome.mutter.keybindings",
    "org.gnome.mutter.wayland.keybindings",
    "com.lantharos.kestrel.media-keys",
];
const TYPING_MODIFIERS: [&str; 3] = ["shift", "mod2", "lock"];
const EDITING_LETTERS: [&str; 6] = ["a", "c", "v", "x", "y", "z"];
const EDITING_KEYS: [&str; 18] = [
    "left",
    "right",
    "up",
    "down",
    "home",
    "end",
    "page_up",
    "page_down",
    "prior",
    "next",
    "backspace",
    "delete",
    "insert",
    "tab",
    "return",
    "escape",
    "space",
    "f4",
];
const LABEL_ORDER: [&str; 6] = ["super", "ctrl", "alt", "shift", "meta", "hyper"];
const LOCK_MODIFIER: &str = "NUM";
const TRIGGER_MODIFIERS: [(&str, &str); 4] = [
    ("CTRL", "<Control>"),
    ("SHIFT", "<Shift>"),
    ("ALT", "<Alt>"),
    ("LOGO", "<Super>"),
];

struct Parsed {
    modifiers: BTreeSet<String>,
    key: String,
}

fn modifier(name: &str) -> String {
    let name = name.to_lowercase();
    match name.as_str() {
        "ctrl" | "control" | "primary" => "ctrl".into(),
        "mod1" => "alt".into(),
        "mod4" | "logo" => "super".into(),
        _ => name,
    }
}

fn parse(accelerator: &str) -> Parsed {
    let mut modifiers = BTreeSet::new();
    let mut rest = accelerator;
    while let Some((name, after)) = rest.strip_prefix('<').and_then(|tail| tail.split_once('>')) {
        modifiers.insert(modifier(name));
        rest = after;
    }
    Parsed {
        modifiers,
        key: rest.to_owned(),
    }
}

pub fn canonical(accelerator: &str) -> String {
    let Parsed { modifiers, key } = parse(accelerator);
    modifiers
        .into_iter()
        .chain([key.to_lowercase()])
        .collect::<Vec<_>>()
        .join("+")
}

pub fn claimable(accelerator: &str) -> bool {
    let Parsed { modifiers, key } = parse(accelerator);
    let held: Vec<&str> = modifiers
        .iter()
        .map(String::as_str)
        .filter(|modifier| !TYPING_MODIFIERS.contains(modifier))
        .collect();
    let name = key.to_lowercase();
    let bare = name.strip_prefix('f').is_some_and(|number| {
        (1..=2).contains(&number.len()) && number.chars().all(|digit| digit.is_ascii_digit())
    }) || name.starts_with("kp_");
    if name.is_empty() {
        return false;
    }
    if held.is_empty() {
        return bare;
    }
    if held == ["ctrl"] && EDITING_LETTERS.contains(&name.as_str()) {
        return false;
    }
    !(held
        .iter()
        .all(|modifier| *modifier == "ctrl" || *modifier == "alt")
        && EDITING_KEYS.contains(&name.as_str()))
}

fn key_label(key: &str) -> String {
    let id = match key.to_lowercase().as_str() {
        "super" => "keys-super",
        "ctrl" => "keys-ctrl",
        "alt" => "keys-alt",
        "shift" => "keys-shift",
        "meta" => "keys-meta",
        "hyper" => "keys-hyper",
        "return" => "keys-enter",
        "escape" => "keys-escape",
        "space" => "keys-space",
        "tab" => "keys-tab",
        "backspace" => "keys-backspace",
        "delete" => "keys-delete",
        "insert" => "keys-insert",
        "home" => "keys-home",
        "end" => "keys-end",
        "page_up" => "keys-page-up",
        "page_down" => "keys-page-down",
        "print" => "keys-print-screen",
        _ if key.chars().count() == 1 => return key.to_uppercase(),
        _ => return key.to_owned(),
    };
    t!(L10N, id)
}

fn label(accelerator: &str) -> String {
    let Parsed { modifiers, key } = parse(accelerator);
    LABEL_ORDER
        .into_iter()
        .filter(|modifier| modifiers.contains(*modifier))
        .chain([key.as_str()])
        .map(key_label)
        .collect::<Vec<_>>()
        .join("+")
}

pub fn labels(accelerators: &[String]) -> String {
    accelerators
        .iter()
        .map(|accelerator| label(accelerator))
        .collect::<Vec<_>>()
        .join(", ")
}

pub fn alternatives(accelerators: &[String]) -> String {
    let mut labelled: Vec<String> = accelerators
        .iter()
        .map(|accelerator| label(accelerator))
        .collect();
    let Some(last) = labelled.pop() else {
        return String::new();
    };
    if labelled.is_empty() {
        return last;
    }
    t!(
        L10N,
        "shortcuts-either",
        first = labelled.join(", "),
        last = last
    )
}

pub fn from_trigger(trigger: &str) -> String {
    let mut parts: Vec<&str> = trigger.split('+').collect();
    let key = parts.pop().unwrap_or_default();
    parts
        .into_iter()
        .filter(|part| !part.eq_ignore_ascii_case(LOCK_MODIFIER))
        .map(|part| {
            TRIGGER_MODIFIERS
                .iter()
                .find(|(name, _)| part.eq_ignore_ascii_case(name))
                .map_or_else(|| format!("<{part}>"), |(_, written)| (*written).to_owned())
        })
        .chain([key.to_owned()])
        .collect()
}

pub fn reserved() -> HashSet<String> {
    let mut accelerators = HashSet::new();
    for settings in KEYBINDING_SCHEMAS.into_iter().filter_map(schemas::open) {
        for key in schemas::keys(&settings) {
            if key == CUSTOM_KEYBINDINGS {
                for path in settings.strv(&key) {
                    let custom = gio::Settings::with_path(CUSTOM_KEYBINDING, &path);
                    accelerators.insert(custom.string("binding").to_string());
                }
            } else if settings.value(&key).type_().as_str() == "as" {
                accelerators.extend(settings.strv(&key).into_iter().map(String::from));
            }
        }
    }
    accelerators
        .into_iter()
        .filter(|accelerator| !accelerator.is_empty())
        .map(|accelerator| canonical(&accelerator))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spellings_of_one_shortcut_match() {
        assert_eq!(
            canonical("<Primary><Shift>K"),
            canonical("<Shift><Control>k")
        );
    }

    #[test]
    fn editing_and_plain_keys_stay_with_apps() {
        assert!(!claimable("<Control>c"));
        assert!(!claimable("<Alt>Tab"));
        assert!(!claimable("a"));
        assert!(claimable("F9"));
        assert!(claimable("<Control><Alt>k"));
    }

    #[test]
    fn triggers_become_accelerators() {
        assert_eq!(from_trigger("CTRL+SHIFT+k"), "<Control><Shift>k");
        assert_eq!(from_trigger("LOGO+space"), "<Super>space");
    }
}
