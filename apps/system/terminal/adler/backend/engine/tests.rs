use std::collections::HashMap;
use std::sync::Arc;

use libghostty_vt::terminal::CursorStyle;

use super::colors::Colors;
use super::input::keys::Held;
use super::input::mouse::{Pointer, PointerAction, PointerButton};
use super::{Engine, Happening, Look, Size};

fn engine(copied: Option<&'static str>) -> Engine {
    let size = Size {
        columns: 40,
        rows: 10,
        cell: [10, 20],
        scale: 1.0,
    };
    let look = Look {
        colors: Colors::new(true, &HashMap::new()),
        cursor: CursorStyle::Block,
        blinks: false,
        history: 1000,
        copies_selection: false,
        clipboard_reads: true,
    };
    let clipboard = Box::new(move || copied.map(str::to_owned));
    Engine::new(size, Arc::new(look), clipboard).unwrap()
}

fn point(
    engine: &mut Engine,
    action: PointerAction,
    button: Option<PointerButton>,
    x: f32,
    y: f32,
) {
    let held = Held {
        ctrl: button.is_none(),
        ..Held::default()
    };
    let pointer = Pointer {
        action,
        button,
        x,
        y,
        held,
    };
    engine.point(pointer).unwrap();
}

fn click(engine: &mut Engine, x: f32, y: f32) {
    let left = Some(PointerButton::Left);
    point(engine, PointerAction::Press, left, x, y);
    point(engine, PointerAction::Release, left, x, y);
}

#[test]
fn clicking_twice_selects_a_word() {
    let mut engine = engine(None);
    engine.read(b"some words here").unwrap();
    click(&mut engine, 75.0, 10.0);
    assert_eq!(engine.selected(), None);
    click(&mut engine, 75.0, 10.0);
    assert_eq!(engine.selected(), Some("words"));
}

#[test]
fn links_are_followed_across_rows() {
    let mut engine = engine(None);
    engine
        .read(b"this one is long: https://luft.computer/a/b/c, and ends")
        .unwrap();
    point(&mut engine, PointerAction::Move, None, 25.0, 30.0);
    assert_eq!(engine.link(), Some("https://luft.computer/a/b/c"));
    point(&mut engine, PointerAction::Move, None, 25.0, 10.0);
    assert_eq!(engine.link(), None);
}

#[test]
fn shells_say_where_their_commands_are() {
    let mut engine = engine(None);
    engine
        .read(b"\x1b]133;A\x07$ \x1b]133;B\x07make it\r\n\x1b]133;C\x07")
        .unwrap();
    assert_eq!(engine.title().unwrap(), "make it");
    engine
        .read(b"no\r\n\x1b]133;D;2\x1b\\\x1b]133;A\x1b\\$ ")
        .unwrap();
    assert_eq!(engine.title().unwrap(), "");
    assert_eq!(engine.failed_commands().unwrap(), [0]);
    let happened = engine.take_happenings();
    let [Happening::Finished(finished)] = happened.as_slice() else {
        panic!("one command finished");
    };
    assert_eq!((finished.text.as_str(), finished.failed), ("make it", true));
}

#[test]
fn clearing_leaves_only_the_prompt() {
    let mut engine = engine(None);
    let lines = "line\r\n".repeat(20);
    let prompt = "\x1b]133;A\x07~/code\r\n$ \x1b]133;B\x07typed";
    engine.read(format!("{lines}{prompt}").as_bytes()).unwrap();
    engine.clear().unwrap();
    engine.read(b"!").unwrap();
    engine.select_all().unwrap();
    engine.copy().unwrap();
    let happened = engine.take_happenings();
    let [Happening::Copied(text)] = happened.as_slice() else {
        panic!("everything left is copied");
    };
    assert_eq!(text, "~/code\n$ typed!");
}

#[test]
fn programs_get_the_clipboard_they_ask_for() {
    let mut engine = engine(Some("hi"));
    engine.read(b"\x1b]52;c;?\x1b\\").unwrap();
    assert_eq!(engine.take_replies(), b"\x1b]52;c;aGk=\x1b\\");
}

#[test]
fn finding_goes_through_matches_on_wrapped_rows() {
    let mut engine = engine(None);
    let line = "x".repeat(37) + "needle";
    engine.read(format!("needle\r\n{line}").as_bytes()).unwrap();
    engine.find("NEEDLE", false, false).unwrap();
    assert_eq!(engine.found(), Some((1, 2)));
    engine.find_next(false).unwrap();
    assert_eq!(engine.found(), Some((0, 2)));
}
