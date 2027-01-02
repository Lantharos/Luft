//! The languages a document can be in, by the names of their syntaxes.

use std::path::Path;
use std::sync::LazyLock;

use syntect::parsing::{SyntaxReference, SyntaxSet};

pub static SYNTAXES: LazyLock<SyntaxSet> = LazyLock::new(two_face::syntax::extra_newlines);

pub type Language = Option<&'static SyntaxReference>;

pub const MARKDOWN: &str = "Markdown";

struct Known {
    syntax: &'static str,
    /// What people call it, when that is something else.
    title: Option<&'static str>,
    /// What starts a comment that goes on to the end of its line.
    comment: Option<&'static str>,
}

const fn known(syntax: &'static str, comment: &'static str) -> Known {
    Known {
        syntax,
        title: None,
        comment: match comment.is_empty() {
            true => None,
            false => Some(comment),
        },
    }
}

const fn called(title: &'static str, syntax: &'static str, comment: &'static str) -> Known {
    Known {
        title: Some(title),
        ..known(syntax, comment)
    }
}

/// What there is to choose from.
const LANGUAGES: [Known; 88] = [
    known("Ada", "--"),
    known("AppleScript", "--"),
    called("AsciiDoc", "AsciiDoc (Asciidoctor)", "//"),
    called("Assembly", "x86_64 Assembly", ";"),
    known("AWK", "#"),
    known("Batch File", "REM"),
    known("BibTeX", "%"),
    known("C", "//"),
    known("C#", "//"),
    known("C++", "//"),
    known("Cabal", "--"),
    known("Caddyfile", "#"),
    known("Clojure", ";"),
    known("CMake", "#"),
    called("COBOL", "COBOL", "*>"),
    known("CoffeeScript", "#"),
    known("Crontab", "#"),
    known("Crystal", "#"),
    known("CSS", ""),
    called("CSV", "Separated Values", ""),
    known("CUE", "//"),
    known("D", "//"),
    known("Dart", "//"),
    known("Diff", ""),
    known("Dockerfile", "#"),
    called("Env", "DotENV", "#"),
    known("Elixir", "#"),
    known("Elm", "--"),
    known("Erlang", "%"),
    known("F#", "//"),
    known("Fish", "#"),
    called("Fortran", "Fortran (Modern)", "!"),
    called("GDScript", "GDScript (Godot Engine)", "#"),
    known("Git Config", "#"),
    known("Git Ignore", "#"),
    known("GLSL", "//"),
    known("Go", "//"),
    known("GraphQL", "#"),
    called("Graphviz", "Graphviz (DOT)", "//"),
    known("Groovy", "//"),
    known("Haskell", "--"),
    known("HTML", ""),
    known("INI", ";"),
    known("Java", "//"),
    known("JavaScript", "//"),
    known("JSON", "//"),
    known("Julia", "#"),
    known("Kotlin", "//"),
    known("LaTeX", "%"),
    called("Lean", "Lean 4", "--"),
    known("Less", "//"),
    known("Lisp", ";"),
    called("Log", "log", ""),
    known("Lua", "--"),
    known("Makefile", "#"),
    known(MARKDOWN, ""),
    known("MATLAB", "%"),
    called("Nginx", "nginx", "#"),
    known("Nim", "#"),
    known("Nix", "#"),
    known("Objective-C", "//"),
    known("OCaml", ""),
    known("Odin", "//"),
    known("Pascal", "//"),
    known("Perl", "#"),
    known("PHP", "//"),
    called("Protocol Buffers", "Protocol Buffer", "//"),
    known("Python", "#"),
    known("QML", "//"),
    known("R", "#"),
    known("Ruby", "#"),
    known("Rust", "//"),
    known("Scala", "//"),
    known("SCSS", "//"),
    called("Shell", "Bourne Again Shell (bash)", "#"),
    known("SQL", "--"),
    known("Svelte", ""),
    known("Swift", "//"),
    known("Terraform", "#"),
    known("TOML", "#"),
    known("TypeScript", "//"),
    called("TypeScript JSX", "TypeScriptReact", "//"),
    known("Typst", "//"),
    called("Vim script", "VimL", "\""),
    called("Vue", "Vue Component", ""),
    known("XML", ""),
    known("YAML", "#"),
    known("Zig", "//"),
];

/// File names and extensions the syntaxes don’t claim themselves.
const ALSO: [(&str, &str); 24] = [
    ("cjs", "JavaScript"),
    ("mjs", "JavaScript"),
    ("jsx", "TypeScriptReact"),
    ("geojson", "JSON"),
    ("json5", "JSON"),
    ("jsonc", "JSON"),
    ("jsonl", "JSON"),
    ("ndjson", "JSON"),
    ("webmanifest", "JSON"),
    ("atom", "XML"),
    ("plist", "XML"),
    ("svg", "XML"),
    ("ui", "XML"),
    ("desktop", "INI"),
    ("editorconfig", "INI"),
    ("mount", "INI"),
    ("service", "INI"),
    ("socket", "INI"),
    ("target", "INI"),
    ("timer", "INI"),
    ("Containerfile", "Dockerfile"),
    ("justfile", "Makefile"),
    ("bashrc", "Bourne Again Shell (bash)"),
    ("patch", "Diff"),
];

/// Files with these endings are written in words, like a document without a name.
const WORDS: [&str; 3] = ["txt", "text", "rtf"];

/// A language to choose, with what people call it.
#[adler::data]
pub struct Choice {
    id: String,
    title: String,
}

pub fn choices() -> Vec<Choice> {
    LANGUAGES
        .iter()
        .map(|known| Choice {
            id: known.syntax.into(),
            title: known.title.unwrap_or(known.syntax).into(),
        })
        .collect()
}

pub fn named(name: &str) -> Language {
    SYNTAXES.find_syntax_by_name(name)
}

/// The language of a file, by its name or else by what its first line says.
pub fn of_file(path: &Path, first: &str) -> Language {
    let name = path.file_name()?.to_str()?;
    let extension = path.extension().and_then(|extension| extension.to_str());
    let also = |wanted: &str| {
        let (_, syntax) = ALSO.iter().find(|(ending, _)| *ending == wanted)?;
        named(syntax)
    };
    also(extension.unwrap_or(name.trim_start_matches('.')))
        .or_else(|| SYNTAXES.find_syntax_by_extension(name))
        .or_else(|| SYNTAXES.find_syntax_by_extension(extension?))
        .or_else(|| SYNTAXES.find_syntax_by_first_line(first))
        .filter(|syntax| syntax.name != "Plain Text")
}

/// The language a block of code in a Markdown document says it’s in.
pub fn of_block(name: &str) -> Language {
    let name = name.split([' ', ',']).next()?;
    if name.is_empty() {
        return None;
    }
    SYNTAXES
        .find_syntax_by_token(name)
        .or_else(|| of_file(Path::new(&format!("code.{name}")), ""))
}

pub fn title(language: &SyntaxReference) -> String {
    LANGUAGES
        .iter()
        .find(|known| known.syntax == language.name)
        .and_then(|known| known.title)
        .unwrap_or(&language.name)
        .into()
}

pub fn comment(language: &SyntaxReference) -> Option<String> {
    LANGUAGES
        .iter()
        .find(|known| known.syntax == language.name)
        .and_then(|known| known.comment)
        .map(Into::into)
}

/// Whether a text is made of words rather than code, and reads best in the font for those.
pub fn is_prose(language: Language, path: Option<&Path>) -> bool {
    match (language, path.and_then(Path::extension)) {
        (Some(language), _) => language.name == MARKDOWN,
        (None, None) => path.is_none(),
        (None, Some(extension)) => WORDS
            .iter()
            .any(|word| extension.eq_ignore_ascii_case(word)),
    }
}
