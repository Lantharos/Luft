//! How a terminal is looked at: its size, what part of it is in sight and what stands out in it.

use adler::{State, command};
use libghostty_vt::terminal::ScrollViewport;

use super::engine::Size;
use super::session::Sight;
use super::terminals::Terminals;

#[command]
pub fn fit(terminals: State<Terminals>, id: u32, size: Size) {
    terminals.ask(id, move |terminal| terminal.fit(size));
}

#[command]
pub fn set_sight(terminals: State<Terminals>, id: u32, sight: Sight) {
    terminals.ask(id, move |terminal| terminal.look(sight));
}

/// Puts a row on top, or goes to the end without one.
#[command]
pub fn scroll_to(terminals: State<Terminals>, id: u32, row: Option<u32>) {
    let place = match row {
        Some(row) => ScrollViewport::Row(row as usize),
        None => ScrollViewport::Bottom,
    };
    terminals.ask(id, move |terminal| terminal.engine.scroll_to(place));
}

/// Goes to the command before what is in sight, or after it.
#[command]
pub fn scroll_to_command(terminals: State<Terminals>, id: u32, forwards: bool) {
    terminals.ask(id, move |terminal| {
        terminal.engine.scroll_to_command(forwards)
    });
}

#[command]
pub fn find_text(
    terminals: State<Terminals>,
    id: u32,
    query: String,
    match_case: bool,
    regex: bool,
) {
    terminals.ask(id, move |terminal| {
        terminal.engine.find(&query, match_case, regex)
    });
}

#[command]
pub fn find_next(terminals: State<Terminals>, id: u32, back: bool) {
    terminals.ask(id, move |terminal| terminal.engine.find_next(back));
}

#[command]
pub fn stop_finding(terminals: State<Terminals>, id: u32) {
    terminals.ask(id, |terminal| terminal.engine.stop_finding());
}

#[command]
pub fn select_all(terminals: State<Terminals>, id: u32) {
    terminals.ask(id, |terminal| terminal.engine.select_all());
}

#[command]
pub fn copy_selection(terminals: State<Terminals>, id: u32) {
    terminals.ask(id, |terminal| terminal.engine.copy());
}

/// Forgets everything above the prompt.
#[command]
pub fn clear(terminals: State<Terminals>, id: u32) {
    terminals.ask(id, |terminal| terminal.engine.clear());
}
