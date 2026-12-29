pub mod menu;
pub mod notice;
pub mod question;
mod splash;
mod text;

use crate::ipc::password::Secret;
use menu::MenuFile;
use question::QuestionFile;

pub use splash::leave;

fn one_line(text: &str) -> String {
    text.chars()
        .map(|character| {
            if character.is_control() {
                ' '
            } else {
                character
            }
        })
        .collect()
}

/// The id of what someone chose, on the splash or, without a display, on the text console.
pub fn choose(menu: &MenuFile) -> Option<String> {
    match splash::choose(menu) {
        Ok(chosen) => Some(chosen),
        Err(error) => {
            eprintln!("Listing \"{}\" as text: {error}", menu.title);
            text::choose(menu)
        }
    }
}

/// What someone typed, or nothing when they went back.
pub fn answer(question: &QuestionFile) -> Option<Secret> {
    splash::answer(question).unwrap_or_else(|error| {
        eprintln!("Asking for \"{}\" as text: {error}", question.placeholder);
        text::answer(question)
    })
}
