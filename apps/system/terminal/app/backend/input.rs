//! What goes into a terminal: keys, text, the mouse and the clipboard.

use adler::{State, command};

use super::engine::{Pointer, Stroke};
use super::terminals::Terminals;

#[command]
pub fn press(terminals: State<Terminals>, id: u32, stroke: Stroke) {
    terminals.ask(id, move |terminal| terminal.engine.press(stroke));
}

/// Types what an input method made.
#[command]
pub fn type_text(terminals: State<Terminals>, id: u32, text: String) {
    terminals.ask(id, move |terminal| terminal.engine.write(&text));
}

/// Shows what an input method is still at, where it will be typed.
#[command]
pub fn compose(terminals: State<Terminals>, id: u32, text: String) {
    terminals.ask(id, move |terminal| {
        terminal.engine.compose(text);
        Ok(())
    });
}

#[command]
pub fn paste(terminals: State<Terminals>, id: u32, text: String) {
    terminals.ask(id, move |terminal| terminal.engine.paste(&text));
}

#[command]
pub fn point(terminals: State<Terminals>, id: u32, pointer: Pointer) {
    terminals.ask(id, move |terminal| terminal.engine.point(pointer));
}

/// Turns the wheel by a number of rows, which can be a part of one.
#[command]
pub fn turn_wheel(terminals: State<Terminals>, id: u32, rows: f32, at: Pointer) {
    terminals.ask(id, move |terminal| terminal.engine.wheel(rows, at));
}

/// Hands over the text on the clipboard to the program that asked for it.
#[command]
pub fn give_clipboard(terminals: State<Terminals>, id: u32, text: String) {
    if let Some(session) = terminals.sessions.borrow().get(&id) {
        session.give_clipboard(text);
    }
}
