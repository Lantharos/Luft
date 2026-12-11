//! Keyboard and pointer events in QEMU's terms, for driving a machine
//! without anything running inside it.

use serde_json::{Value, json};

/// Pointer positions are absolute, from 0 to this along each side of the screen.
const ABSOLUTE: u32 = 0x7fff;

fn shifted(character: char) -> Option<char> {
    let unshifted = match character {
        '!' => '1',
        '@' => '2',
        '#' => '3',
        '$' => '4',
        '%' => '5',
        '^' => '6',
        '&' => '7',
        '*' => '8',
        '(' => '9',
        ')' => '0',
        '_' => '-',
        '+' => '=',
        '{' => '[',
        '}' => ']',
        '|' => '\\',
        ':' => ';',
        '"' => '\'',
        '<' => ',',
        '>' => '.',
        '?' => '/',
        '~' => '`',
        upper if upper.is_ascii_uppercase() => upper.to_ascii_lowercase(),
        _ => return None,
    };
    Some(unshifted)
}

fn qcode(character: char) -> Option<&'static str> {
    const LETTERS: [&str; 26] = [
        "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r",
        "s", "t", "u", "v", "w", "x", "y", "z",
    ];
    const DIGITS: [&str; 10] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    Some(match character {
        'a'..='z' => LETTERS[character as usize - 'a' as usize],
        '0'..='9' => DIGITS[character as usize - '0' as usize],
        ' ' => "spc",
        '\n' => "ret",
        '\t' => "tab",
        '-' => "minus",
        '=' => "equal",
        '[' => "bracket_left",
        ']' => "bracket_right",
        '\\' => "backslash",
        ';' => "semicolon",
        '\'' => "apostrophe",
        ',' => "comma",
        '.' => "dot",
        '/' => "slash",
        '`' => "grave_accent",
        _ => return None,
    })
}

/// The keys for a name a person would write, such as `ctrl`, `Return`,
/// `super`, `F5` or `a`.
pub fn named(name: &str) -> Option<String> {
    let lower = name.to_ascii_lowercase();
    let code = match lower.as_str() {
        "ctrl" | "control" => "ctrl",
        "alt" => "alt",
        "altgr" => "alt_r",
        "shift" => "shift",
        "super" | "meta" | "win" | "logo" => "meta_l",
        "enter" | "return" => "ret",
        "escape" | "esc" => "esc",
        "backspace" => "backspace",
        "delete" | "del" => "delete",
        "insert" => "insert",
        "home" => "home",
        "end" => "end",
        "pageup" => "pgup",
        "pagedown" => "pgdn",
        "up" => "up",
        "down" => "down",
        "left" => "left",
        "right" => "right",
        "space" => "spc",
        "tab" => "tab",
        "print" => "print",
        "menu" => "menu",
        function
            if function.len() <= 3
                && function.starts_with('f')
                && function[1..]
                    .parse::<u8>()
                    .is_ok_and(|number| (1..=12).contains(&number)) =>
        {
            return Some(function.to_owned());
        }
        _ => {
            let mut characters = name.chars();
            let character = characters.next()?;
            if characters.next().is_some() {
                return None;
            }
            return qcode(character.to_ascii_lowercase()).map(str::to_owned);
        }
    };
    Some(code.to_owned())
}

fn key(code: &str, down: bool) -> Value {
    json!({ "type": "key", "data": { "down": down, "key": { "type": "qcode", "data": code } } })
}

/// The events that type `text`, one batch per character: what can't be
/// typed on a US keyboard is left out.
pub fn typing(text: &str) -> Vec<Vec<Value>> {
    text.chars()
        .filter_map(|character| {
            let (base, shift) = match shifted(character) {
                Some(base) => (base, true),
                None => (character, false),
            };
            let code = qcode(base)?;
            let mut events = Vec::with_capacity(4);
            if shift {
                events.push(key("shift", true));
            }
            events.push(key(code, true));
            events.push(key(code, false));
            if shift {
                events.push(key("shift", false));
            }
            Some(events)
        })
        .collect()
}

/// Presses keys in order and lets them go in reverse, as a person holds a shortcut.
pub fn chord(codes: &[String]) -> (Vec<Value>, Vec<Value>) {
    let down = codes.iter().map(|code| key(code, true)).collect();
    let up = codes.iter().rev().map(|code| key(code, false)).collect();
    (down, up)
}

pub fn pointer(x: u32, y: u32, width: u32, height: u32) -> Vec<Value> {
    let scale = |position: u32, size: u32| {
        (u64::from(position.min(size.saturating_sub(1))) * u64::from(ABSOLUTE)
            / u64::from(size.saturating_sub(1).max(1))) as u32
    };
    vec![
        json!({ "type": "abs", "data": { "axis": "x", "value": scale(x, width) } }),
        json!({ "type": "abs", "data": { "axis": "y", "value": scale(y, height) } }),
    ]
}

pub fn button(button: &str, down: bool) -> Value {
    json!({ "type": "btn", "data": { "down": down, "button": button } })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn codes(batch: &[Value]) -> Vec<(&str, bool)> {
        batch
            .iter()
            .map(|event| {
                (
                    event["data"]["key"]["data"].as_str().unwrap(),
                    event["data"]["down"].as_bool().unwrap(),
                )
            })
            .collect()
    }

    #[test]
    fn capitals_and_symbols_are_typed_with_shift_held() {
        let typed = typing("A:");
        assert_eq!(
            codes(&typed[0]),
            [("shift", true), ("a", true), ("a", false), ("shift", false)]
        );
        assert_eq!(codes(&typed[1])[1], ("semicolon", true));
    }

    #[test]
    fn pointer_positions_reach_both_edges_of_the_screen() {
        let corner = pointer(1919, 1079, 1920, 1080);
        assert_eq!(corner[0]["data"]["value"], ABSOLUTE);
        assert_eq!(corner[1]["data"]["value"], ABSOLUTE);
        assert_eq!(pointer(0, 0, 1920, 1080)[0]["data"]["value"], 0);
    }

    #[test]
    fn keys_are_named_the_way_people_write_them() {
        assert_eq!(named("Return").as_deref(), Some("ret"));
        assert_eq!(named("super").as_deref(), Some("meta_l"));
        assert_eq!(named("F5").as_deref(), Some("f5"));
        assert_eq!(named("T").as_deref(), Some("t"));
        assert_eq!(named("hyper"), None);
    }
}
