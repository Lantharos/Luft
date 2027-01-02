---
title: Edit text
description: "Show documents of any length in an Adler app and let people edit them, with highlighting, search, folding, several carets and spell checking."
---

`<textEditor>` shows a document and lets people write in it. The document lives in Rust, and only the lines on screen are laid out, so a file of 100 MB scrolls and types like an empty one.

```tsx
import { createDocument } from "@lantharos/adler";

const document = createDocument("Dear Ada,\n");

<textEditor
  class="flex-1 p-3 font-mono text-[14px]"
  accessibility={{ role: "textbox", label: "Letter" }}
  document={document}
  wrap
  placeholder="Write something"
/>;
```

Typing, input methods, the clipboard, dragging text, undo, word and line movement, several carets and scrolling work from there. `document.text()` gives the text back. [The editor example](https://github.com/Lantharos/Adler/tree/main/examples/editor) is a small code editor.

For a field with one line, use Kontur’s `TextField`.

## Documents from Rust

Files are best opened in Rust, so a long text never has to go through the interface. Keep the `Document` for as long as it is on screen, and send it like any other value:

```rust
use adler::edit::Document;

/// What is open.
static PAGE: Topic<Page> = Topic::new("page");

#[adler::data]
#[derive(Clone)]
struct Page {
    document: Document,
}

#[command]
async fn open(document: State<Document>, file: PathBuf) -> adler::Result {
    let opened = Document::clone(&document);
    adler::blocking(move || std::fs::read_to_string(file).map(|text| opened.open(&text))).await?;
    Ok(())
}
```

The interface gets a number, and `createDocument(page().document)` makes the same kind of document from it. Clones are all the same document and work from every thread. Places in the text count bytes in Rust, and the same units as a string’s in the interface.

Save with `save`, which counts the document as saved if writing went well. What someone types while the file is being written is still unsaved then.

```rust
let saved = Document::clone(&document);
adler::blocking(move || saved.save(|text| std::fs::write(file, text))).await?;
```

Line endings from Windows are kept. `set_text` changes only what is different, so carets and folds stay when a file changed on disk.

## What to show about it

`document.state()` is a signal with what an interface usually shows: `line` and `column`, `length`, `lines`, `selected`, `carets`, `changed`, `canUndo` and `canRedo`, and how many `matches` a search has.

```tsx
<view>{() => `Line ${document.state().line}, column ${document.state().column}`}</view>
```

Call the document’s functions from menus and buttons. `run` does what a key would, such as `document.run("toggleComment")`, and there are `insert`, `edit`, `select`, `goTo`, `copy`, `cut` and `paste`.

## Options

| Attribute | What it does |
| --- | --- |
| `wrap` | Breaks lines that are too long to fit |
| `lineNumbers` | Shows line numbers |
| `folding` | Shows arrows that fold away what is inside a line |
| `currentLine` | Marks the line the caret is in |
| `marks` | Marks the brackets at the caret, and other places with the text that is selected |
| `roomBelow` | How much of the height stays empty below the last line, from 0 to 1 |
| `placeholder` | Shows while there is no text |
| `colors` | The colours of the caret, selection, numbers, marks and matches |
| `looks` | How highlighted text looks, by name |
| `manners` | How the document behaves while someone writes in it, as below |
| `onKey` | Hears keys before the editor does. Return `true` for the ones it used. |
| `onMenu` | Right-clicks, and touching and holding |
| `onScroll` | How far it is scrolled, for a scroll bar. `scrollEditor` and `scrollEditorBy` move it. |
| `onZoom` | Turning the wheel with Ctrl held, with `1` to make the text larger and `-1` to make it smaller |

The font, text size, line height, padding and text colour come from `class` or `style`.

`manners` belong to the document, and Rust sets them with `set_manners`:

```tsx
<textEditor manners={{ tabWidth: 4, indent: 4, closeBrackets: true, comment: "//" }} … />
```

With `indent`, Tab indents and a new line after a bracket goes further in. Without it, Tab moves on to the next control. `readOnly` still lets people select and copy.

## Highlighting

Adler has no highlighter of its own. Give a document one, and it is asked for the lines around what is on screen, on a thread of its own:

```rust
use adler::edit::{Found, Highlighter, Text};

struct Comments;

impl Highlighter for Comments {
    fn highlight(&mut self, text: &Text, range: Range<usize>, found: &mut Found) {
        let mut start = range.start;
        for line in text.slice(range).split('\n') {
            if line.starts_with('#') {
                found.add(start..start + line.len(), "comment");
            }
            start += line.len() + 1;
        }
    }
}

document.highlight_with(Comments);
```

The interface says how each name looks:

```tsx
<textEditor looks={{ comment: { color: { light: "#7b8190", dark: "#7d8594" }, italic: true } }} … />
```

A parser that keeps a tree, such as tree-sitter, gets every edit in `edited` and the whole text in `opened`.

## Search

```tsx
document.find("color", { wholeWords: true, select: true });
document.findNext();
document.replace("colour");
const count = document.replaceAll("colour");
document.find("");
```

`find` marks every match and keeps the marks up to date while the text changes. Long documents are searched in the background, and counting stops at 100,000 matches. With `pattern`, the text is a [regular expression](https://docs.rs/regex/latest/regex/#syntax), and `$1` in a replacement is its first group. `state().badPattern` says when it isn’t a valid one yet.

## Spelling

```tsx
document.checkSpelling("en_GB");

const word = document.misspelled();
const better = word && (await document.suggestions(document.text().slice(...word)));
```

This uses the Hunspell dictionaries that are installed, and does nothing for a language without one. Checking is off until you ask for it. `learn` takes a word as right from then on, in that document.

## Keys

They work on top of [the ones every text field has](/build/conventions/).

| Keys | What they do |
| --- | --- |
| Ctrl+click | Adds a caret |
| Ctrl+Alt+Up, Ctrl+Alt+Down | Adds a caret above or below |
| Alt+drag | Selects a rectangle |
| Middle click | Scrolls as the pointer moves away, up, down and sideways, until the next click or key |

With `indent` set, these do too:

| Keys | What they do |
| --- | --- |
| Ctrl+D | Selects the next place with the same text too |
| Ctrl+Shift+L | Selects every place with the same text |
| Ctrl+L | Selects lines |
| Alt+Up, Alt+Down | Moves lines |
| Shift+Alt+Up, Shift+Alt+Down | Copies lines |
| Ctrl+Shift+K | Deletes lines |
| Ctrl+Enter, Ctrl+Shift+Enter | Starts a line below or above |
| Ctrl+[, Ctrl+] | Changes how far lines are indented |
| Ctrl+Shift+[, Ctrl+Shift+] | Folds and unfolds |
| Ctrl+/ | Turns lines into comments and back |
| Ctrl+Shift+\ | Goes to the other bracket |
