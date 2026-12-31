use std::io::{self, BufRead, Write};

use rustix::termios::{LocalModes, OptionalActions, tcgetattr, tcgetwinsize, tcsetattr};

use super::menu::{DETAILS, MenuFile};
use super::question::{Kind, QuestionFile};
use crate::ipc::password::Secret;

const CLEAR: &str = "\x1b[H\x1b[2J";
const SMALLEST_PAGE: usize = 5;
const USUAL_ROWS: usize = 24;

fn read_line() -> Option<String> {
    let mut line = String::new();
    match io::stdin().lock().read_line(&mut line) {
        Ok(0) | Err(_) => None,
        Ok(_) => Some(line.trim().to_owned()),
    }
}

fn page_length() -> usize {
    let rows = tcgetwinsize(io::stdout())
        .map(|size| usize::from(size.ws_row))
        .ok()
        .filter(|rows| *rows > 0)
        .unwrap_or(USUAL_ROWS);
    rows.saturating_sub(3).max(SMALLEST_PAGE)
}

fn show_details(menu: &MenuFile) {
    let mut out = io::stdout().lock();
    for page in menu.details.chunks(page_length()) {
        let _ = write!(out, "{CLEAR}");
        for line in page {
            let _ = writeln!(out, "{line}");
        }
        let _ = write!(
            out,
            "\nPress Enter for more, or type q and press Enter to go back: "
        );
        let _ = out.flush();
        if read_line().is_none_or(|answer| answer.eq_ignore_ascii_case("q")) {
            return;
        }
    }
}

fn show_choices(menu: &MenuFile) {
    let mut out = io::stdout().lock();
    let _ = writeln!(out, "{CLEAR}{}", menu.title);
    if let Some(reason) = &menu.reason {
        let _ = writeln!(out, "{reason}");
    }
    let _ = writeln!(out);
    for (number, choice) in menu.choices.iter().enumerate() {
        let _ = writeln!(out, "  {}  {}", number + 1, choice.label);
    }
    let _ = write!(out, "\nType a number and press Enter: ");
    let _ = out.flush();
}

pub fn choose(menu: &MenuFile) -> Option<String> {
    loop {
        show_choices(menu);
        let answer = read_line()?;
        let Some(choice) = answer
            .parse::<usize>()
            .ok()
            .and_then(|number| menu.choices.get(number.checked_sub(1)?))
        else {
            continue;
        };
        if choice.id == DETAILS {
            show_details(menu);
            continue;
        }
        return Some(choice.id.clone());
    }
}

/// Reads a line into memory that is wiped, which the console doesn't show unless it's a name.
fn read_secret(shown: bool) -> Option<Secret> {
    let console = io::stdin();
    let saved = tcgetattr(&console).ok()?;
    let mut modes = saved.clone();
    modes.local_modes.set(LocalModes::ECHO, shown);
    tcsetattr(&console, OptionalActions::Flush, &modes).ok()?;
    let secret = Secret::read_line(&console);
    let _ = tcsetattr(&console, OptionalActions::Flush, &saved);
    secret.ok()
}

pub fn answer(question: &QuestionFile) -> Option<Secret> {
    let mut out = io::stdout().lock();
    let _ = writeln!(out, "{CLEAR}{}", question.title);
    if let Some(rejected) = &question.rejected {
        let _ = writeln!(out, "{rejected}");
    }
    let _ = write!(
        out,
        "\nPress Enter alone to go back.\n{}: ",
        question.placeholder
    );
    let _ = out.flush();
    let mut typed = read_secret(question.kind == Kind::Name)?;
    let _ = writeln!(out);
    if question.kind == Kind::RecoveryKey {
        typed.tidy_recovery_key();
    }
    (typed.characters() > 0).then_some(typed)
}
