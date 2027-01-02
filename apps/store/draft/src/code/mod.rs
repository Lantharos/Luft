//! What is what in a program, from the syntaxes Sublime Text and bat use.

pub mod languages;
pub mod reading;

use std::ops::Range;
use std::sync::LazyLock;

use adler::edit::{Edit, Found, Highlighter, Text};
use syntect::parsing::{ParseState, Scope, ScopeStack, ScopeStackOp, SyntaxReference};

use languages::{Language, SYNTAXES};

/// What a scope is called in the interface. The first that fits counts.
static NAMES: LazyLock<Vec<(Scope, &str)>> = LazyLock::new(|| {
    [
        ("punctuation.definition.comment", "comment"),
        ("comment", "comment"),
        ("markup.heading", "heading"),
        ("entity.name.section", "heading"),
        ("markup.bold", "strong"),
        ("markup.italic", "emphasis"),
        ("markup.underline.link", "link"),
        ("markup.raw", "string"),
        ("constant.other.color", "constant"),
        ("string", "string"),
        ("constant", "constant"),
        ("keyword.operator", "operator"),
        ("keyword", "keyword"),
        ("storage", "keyword"),
        ("entity.name.function", "function"),
        ("variable.function", "function"),
        ("support.function", "function"),
        ("entity.name.tag", "keyword"),
        ("entity.name", "type"),
        ("entity.other.attribute-name", "property"),
        ("support.type.property-name", "property"),
        ("meta.mapping.key", "property"),
        ("support", "type"),
        ("variable.language", "constant"),
        ("punctuation", "operator"),
    ]
    .into_iter()
    .map(|(scope, name)| (Scope::new(scope).unwrap(), name))
    .collect()
});

/// Lines between places the highlighter can go on from.
const STEP: usize = 64;
/// Lines longer than this stay plain.
const LONGEST: usize = 4096;

#[derive(Clone)]
struct Reader {
    parser: ParseState,
    scopes: ScopeStack,
}

impl Reader {
    fn new(syntax: &SyntaxReference) -> Self {
        Self {
            parser: ParseState::new(syntax),
            scopes: ScopeStack::new(),
        }
    }

    fn name(&self) -> Option<&'static str> {
        self.scopes.as_slice().iter().rev().find_map(|scope| {
            NAMES
                .iter()
                .find(|(prefix, _)| prefix.is_prefix_of(*scope))
                .map(|(_, name)| *name)
        })
    }

    /// Reads a line with its end, and says what its parts are.
    fn read(&mut self, line: &str, mut part: impl FnMut(Range<usize>, Option<&'static str>)) {
        if line.len() > LONGEST {
            return part(0..line.len(), None);
        }
        let changes: Vec<(usize, ScopeStackOp)> =
            self.parser.parse_line(line, &SYNTAXES).unwrap_or_default();
        let mut from = 0;
        for (at, change) in changes {
            if at > from {
                part(from..at, self.name());
                from = at;
            }
            let _ = self.scopes.apply(&change);
        }
        if from < line.len() {
            part(from..line.len(), self.name());
        }
    }
}

/// Leaves a document the way it is.
pub struct Plain;

impl Highlighter for Plain {
    fn highlight(&mut self, _: &Text, _: Range<usize>, _: &mut Found) {}
}

/// Colours a document, and remembers how things stood every few lines.
pub struct Code {
    steps: Vec<Reader>,
}

impl Code {
    pub fn new(syntax: &'static SyntaxReference) -> Self {
        Self {
            steps: vec![Reader::new(syntax)],
        }
    }
}

impl Highlighter for Code {
    fn opened(&mut self, _: &Text) {
        self.steps.truncate(1);
    }

    fn edited(&mut self, before: &Text, _: &Text, edits: &[Edit]) {
        let first = edits.iter().map(|edit| edit.range.start).min();
        let line = before.line_at(first.unwrap_or(0));
        self.steps.truncate(line / STEP + 1);
    }

    fn highlight(&mut self, text: &Text, range: Range<usize>, found: &mut Found) {
        let (from, to) = (text.line_at(range.start), text.line_at(range.end));
        let step = (from / STEP).min(self.steps.len() - 1);
        let mut reader = self.steps[step].clone();
        for at in step * STEP..=to {
            if at % STEP == 0 && at / STEP == self.steps.len() {
                self.steps.push(reader.clone());
            }
            let start = text.line_start(at);
            reader.read(&format!("{}\n", text.line(at)), |part, name| {
                if let Some(name) = name.filter(|_| at >= from) {
                    let end = text.line_end(at);
                    found.add(start + part.start..(start + part.end).min(end), name);
                }
            });
        }
    }
}

/// A part of a line that looks the same throughout.
#[adler::data]
#[derive(Clone)]
pub struct Piece {
    text: String,
    look: Option<String>,
}

/// Coloured lines, for a picture of a text.
pub type Excerpt = Vec<Vec<Piece>>;

/// The first lines of a text, coloured.
pub fn excerpt(language: Language, text: &str, lines: usize) -> Excerpt {
    let mut reader = language.map(Reader::new);
    text.lines()
        .take(lines)
        .map(|line| {
            let line = format!("{}\n", line.replace('\t', "  "));
            let mut pieces = Vec::new();
            let mut add = |part: Range<usize>, name: Option<&str>| {
                pieces.push(Piece {
                    text: line[part].trim_end_matches('\n').to_owned(),
                    look: name.map(str::to_owned),
                });
            };
            match &mut reader {
                Some(reader) => reader.read(&line, add),
                None => add(0..line.len(), None),
            }
            pieces.retain(|piece| !piece.text.is_empty());
            pieces
        })
        .collect()
}
