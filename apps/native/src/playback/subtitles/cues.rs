use std::collections::BTreeSet;

const ENTITIES: [(&str, &str); 7] = [
    ("&lt;", "<"),
    ("&gt;", ">"),
    ("&quot;", "\""),
    ("&apos;", "'"),
    ("&#39;", "'"),
    ("&nbsp;", " "),
    ("&amp;", "&"),
];

/// Something said, from one moment to another in milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Cue {
    pub start: u64,
    pub end: u64,
    pub text: String,
}

impl Cue {
    pub fn new(start: u64, end: u64, marked_up: &str) -> Option<Self> {
        let text = plain(marked_up);
        (!text.is_empty() && end > start).then_some(Self { start, end, text })
    }
}

/// Takes out `<i>` and `{\an8}`, and writes out `&amp;`.
fn plain(text: &str) -> String {
    let mut shown = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find(['<', '{']) {
        let close = match &rest.as_bytes()[at..] {
            [b'{', b'\\', ..] => '}',
            [b'<', next, ..] if *next == b'/' || next.is_ascii_alphanumeric() => '>',
            _ => {
                shown.push_str(&rest[..=at]);
                rest = &rest[at + 1..];
                continue;
            }
        };
        let Some(length) = rest[at..].find(close) else {
            break;
        };
        shown.push_str(&rest[..at]);
        rest = &rest[at + length + 1..];
    }
    shown.push_str(rest);
    let written = ENTITIES
        .iter()
        .fold(shown, |text, (name, mark)| text.replace(name, mark));
    written.trim().to_owned()
}

/// The cues that are known so far, in the order they are said.
#[derive(Default)]
pub struct Cues(BTreeSet<Cue>);

impl Cues {
    pub fn add(&mut self, cue: Cue) {
        self.0.insert(cue);
    }

    pub fn clear(&mut self) {
        self.0.clear();
    }

    /// What is said at a moment, and when that changes next.
    pub fn at(&self, now: u64) -> (Option<String>, Option<u64>) {
        let mut said = Vec::new();
        let mut next: Option<u64> = None;
        for Cue { start, end, text } in &self.0 {
            if *start > now {
                next = Some(next.map_or(*start, |next| next.min(*start)));
                break;
            }
            if now < *end {
                said.push(text.as_str());
                next = Some(next.map_or(*end, |next| next.min(*end)));
            }
        }
        ((!said.is_empty()).then(|| said.join("\n")), next)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_what_is_said() {
        let mut cues = Cues::default();
        for (start, end, text) in [(1000, 3000, "one"), (2000, 2500, "two"), (5000, 6000, "x")] {
            cues.add(Cue::new(start, end, text).unwrap());
        }
        assert_eq!(cues.at(0), (None, Some(1000)));
        assert_eq!(cues.at(1000), (Some("one".into()), Some(2000)));
        assert_eq!(cues.at(2400), (Some("one\ntwo".into()), Some(2500)));
        assert_eq!(cues.at(3000), (None, Some(5000)));
        assert_eq!(cues.at(6000), (None, None));
    }

    #[test]
    fn keeps_what_only_looks_like_markup() {
        assert_eq!(plain("1 < 2 {so} <b>I &lt;3 it</b>"), "1 < 2 {so} I <3 it");
    }
}
