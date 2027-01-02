use std::path::Path;
use std::sync::LazyLock;

use serde::Serialize;
use syntect::easy::ScopeRegionIterator;
use syntect::parsing::{ParseState, Scope, ScopeStack, SyntaxSet};

static SYNTAXES: LazyLock<SyntaxSet> = LazyLock::new(SyntaxSet::load_defaults_newlines);
static PALETTE: LazyLock<Vec<(Scope, Shade)>> = LazyLock::new(|| {
    [
        ("comment", Shade::Comment),
        ("string", Shade::String),
        ("constant", Shade::Constant),
        ("keyword", Shade::Keyword),
        ("storage", Shade::Keyword),
        ("entity.name.function", Shade::Function),
        ("support.function", Shade::Function),
        ("entity.name", Shade::Type),
        ("entity.other.attribute-name", Shade::Type),
        ("support.type", Shade::Type),
        ("variable.language", Shade::Constant),
    ]
    .into_iter()
    .map(|(scope, style)| (Scope::new(scope).unwrap(), style))
    .collect()
});

/// What a part of a program is, which its color tells.
#[derive(Clone, Copy, PartialEq, Serialize, adler::Type)]
#[serde(rename_all = "camelCase")]
pub enum Shade {
    Text,
    Comment,
    Keyword,
    Constant,
    String,
    Function,
    Type,
}

pub type Line = Vec<(Shade, String)>;

fn style(context: &ScopeStack) -> Shade {
    context
        .scopes
        .iter()
        .rev()
        .find_map(|scope| {
            PALETTE
                .iter()
                .find(|(prefix, _)| prefix.is_prefix_of(*scope))
                .map(|(_, style)| *style)
        })
        .unwrap_or(Shade::Text)
}

pub fn highlight(name: &Path, source: &str) -> Option<(Vec<Line>, usize)> {
    let extension = name.extension().or_else(|| name.file_name())?.to_str()?;
    if matches!(extension, "txt" | "log" | "csv" | "tsv") {
        return None;
    }
    let extension = match extension {
        "ts" | "tsx" | "jsx" | "mjs" => "js",
        "svelte" => "html",
        other => other,
    };
    let syntax = SYNTAXES.find_syntax_by_extension(extension)?;
    let mut parser = ParseState::new(syntax);
    let mut stack = ScopeStack::new();
    let mut lines = Vec::new();
    let mut offset = 0;
    for line in source.split_inclusive('\n') {
        if line.len() > 2048 || offset + line.len() > 64 * 1024 {
            break;
        }
        let ops = parser.parse_line(line, &SYNTAXES).ok()?;
        let mut tokens = Line::new();
        for (part, op) in ScopeRegionIterator::new(&ops, line) {
            stack.apply(op).ok()?;
            let part = part.trim_end_matches(['\n', '\r']);
            if part.is_empty() {
                continue;
            }
            let color = style(&stack);
            if let Some((previous, value)) = tokens.last_mut()
                && *previous == color
            {
                value.push_str(part);
            } else {
                tokens.push((color, part.to_owned()));
            }
        }
        lines.push(tokens);
        offset += line.len();
    }
    (offset > 0).then_some((lines, offset))
}
