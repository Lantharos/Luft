use std::fmt::Write;
use std::sync::Arc;

use super::time::OwnZone;

const LONGEST_LINE: usize = 75;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Property {
    pub name: String,
    /// Values as the file writes them, quotes and lists included.
    pub params: Vec<(String, String)>,
    pub value: String,
    /// The zone its `TZID` names, when only the file knows that.
    pub own_zone: Option<Arc<OwnZone>>,
}

impl Property {
    pub fn new(name: &str, value: impl Into<String>) -> Self {
        Self {
            name: name.to_owned(),
            params: Vec::new(),
            value: value.into(),
            own_zone: None,
        }
    }

    pub fn with(mut self, param: &str, value: &str) -> Self {
        let value = if value.contains([':', ';', ',']) {
            format!("\"{value}\"")
        } else {
            value.to_owned()
        };
        self.params.push((param.to_owned(), value));
        self
    }

    pub fn param(&self, name: &str) -> Option<&str> {
        self.params
            .iter()
            .find(|(param, _)| param.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.trim_matches('"'))
    }

    pub fn text(&self) -> String {
        unescaped(&self.value)
    }

    pub fn parse(line: &str) -> Option<Self> {
        let (head, value) = split_outside_quotes(line, ':')?;
        let mut parts = split_all_outside_quotes(head, ';').into_iter();
        let name = parts.next()?.trim().to_ascii_uppercase();
        let params = parts
            .filter_map(|part| part.split_once('='))
            .map(|(key, value)| (key.to_ascii_uppercase(), value.to_owned()))
            .collect();
        Some(Self {
            name,
            params,
            value: value.to_owned(),
            own_zone: None,
        })
    }

    pub fn write(&self, out: &mut String) {
        let mut line = self.name.clone();
        for (key, value) in &self.params {
            let _ = write!(line, ";{key}={value}");
        }
        line.push(':');
        line.push_str(&self.value);
        fold(&line, out);
    }
}

fn split_outside_quotes(text: &str, separator: char) -> Option<(&str, &str)> {
    let mut quoted = false;
    for (index, character) in text.char_indices() {
        match character {
            '"' => quoted = !quoted,
            found if found == separator && !quoted => {
                return Some((&text[..index], &text[index + 1..]));
            }
            _ => {}
        }
    }
    None
}

fn split_all_outside_quotes(mut text: &str, separator: char) -> Vec<&str> {
    let mut parts = Vec::new();
    while let Some((part, rest)) = split_outside_quotes(text, separator) {
        parts.push(part);
        text = rest;
    }
    parts.push(text);
    parts
}

pub fn unfolded(text: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for line in text.split('\n') {
        let line = line.strip_suffix('\r').unwrap_or(line);
        match (line.strip_prefix([' ', '\t']), lines.last_mut()) {
            (Some(rest), Some(previous)) => previous.push_str(rest),
            _ if line.is_empty() => {}
            _ => lines.push(line.to_owned()),
        }
    }
    lines
}

fn fold(line: &str, out: &mut String) {
    let mut width = 0;
    for character in line.chars() {
        let size = character.len_utf8();
        if width + size > LONGEST_LINE {
            out.push_str("\r\n ");
            width = 1;
        }
        out.push(character);
        width += size;
    }
    out.push_str("\r\n");
}

pub fn unescaped(value: &str) -> String {
    let mut text = String::with_capacity(value.len());
    let mut characters = value.chars();
    while let Some(character) = characters.next() {
        if character != '\\' {
            text.push(character);
            continue;
        }
        match characters.next() {
            Some('n' | 'N') => text.push('\n'),
            Some(other) => text.push(other),
            None => {}
        }
    }
    text
}

pub fn escaped(text: &str) -> String {
    let mut value = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '\\' | ';' | ',' => {
                value.push('\\');
                value.push(character);
            }
            '\n' => value.push_str("\\n"),
            '\r' => {}
            other => value.push(other),
        }
    }
    value
}

#[cfg(test)]
mod tests {
    use super::{Property, escaped, unescaped, unfolded};

    #[test]
    fn folded_lines_and_quoted_parameters_are_read() {
        let lines = unfolded(
            "BEGIN:VEVENT\r\nDESCRIPTION:Bring the\r\n  slides\r\nATTENDEE;CN=\"Ada; Lovelace\":mailto:ada@example.com\r\n",
        );
        assert_eq!(lines.len(), 3);
        assert_eq!(
            Property::parse(&lines[1]).unwrap().value,
            "Bring the slides"
        );
        let attendee = Property::parse(&lines[2]).unwrap();
        assert_eq!(attendee.param("cn"), Some("Ada; Lovelace"));
        assert_eq!(attendee.value, "mailto:ada@example.com");
    }

    #[test]
    fn parameters_are_written_back_as_they_were() {
        let line = "ATTENDEE;MEMBER=\"mailto:a@b.c\",\"mailto:d@b.c\";X-TAGS=ONE,TWO:mailto:ada@example.com";
        let mut out = String::new();
        Property::parse(line).unwrap().write(&mut out);
        assert_eq!(unfolded(&out), [line]);
    }

    #[test]
    fn long_lines_fold_and_text_round_trips() {
        let text = "Plan; review, and ship\nthe calendar ".repeat(5);
        let mut out = String::new();
        Property::new("SUMMARY", escaped(&text)).write(&mut out);
        assert!(out.split("\r\n").all(|line| line.len() <= 75));
        let read = Property::parse(&unfolded(&out)[0]).unwrap();
        assert_eq!(unescaped(&read.value), text);
    }
}
