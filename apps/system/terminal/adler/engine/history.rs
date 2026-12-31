//! The commands run in a terminal, and where they are in it.

use std::collections::VecDeque;
use std::time::{Duration, SystemTime};

use libghostty_vt::error::Result;
use libghostty_vt::fmt::Formatter;
use libghostty_vt::grid_ref::TrackedGridRef;
use libghostty_vt::point::{Coordinate, Point, Space};
use libghostty_vt::screen::Screen;
use libghostty_vt::selection::Selection;

use super::Terminal;
use super::heard::words;

const KEPT: usize = 1000;
/// How much of a command's output has to be in sight for its line to stay on top.
const LEAST_OUTPUT: u32 = 5;
/// What a program ends with after Ctrl+C.
const INTERRUPTED: i32 = 130;

pub struct Command {
    prompt: TrackedGridRef<'static>,
    line: TrackedGridRef<'static>,
    text: String,
    started: Option<SystemTime>,
    took: Option<Duration>,
    failed: bool,
}

pub struct Finished {
    pub text: String,
    pub took: Duration,
    pub failed: bool,
}

/// A command whose line is scrolled out of sight while its output isn't.
pub struct Pinned {
    pub text: String,
    pub started: SystemTime,
    pub took: Option<Duration>,
}

#[derive(Default)]
pub struct History(VecDeque<Command>);

fn cursor(terminal: &Terminal) -> Result<Coordinate> {
    Ok(Coordinate {
        x: terminal.cursor_x()?,
        y: u32::from(terminal.cursor_y()?),
    })
}

fn row(at: &TrackedGridRef) -> Option<u32> {
    at.point(Space::Screen).ok()?.map(|point| point.y)
}

impl Command {
    fn row(&self) -> Option<u32> {
        row(&self.line)
    }
}

impl History {
    /// Whether the shell tells where its commands are.
    pub fn told(&self) -> bool {
        !self.0.is_empty()
    }

    /// The command that runs right now.
    pub fn running(&self) -> Option<&str> {
        let last = self.0.back()?;
        (last.started.is_some() && last.took.is_none()).then_some(&last.text)
    }

    /// The row in sight where the prompt starts, while the shell waits for a command.
    pub fn prompt(&self, terminal: &Terminal) -> Result<Option<u32>> {
        let Some(last) = self.0.back() else {
            return Ok(Some(cursor(terminal)?.y));
        };
        if last.started.is_some() {
            return Ok(None);
        }
        Ok(last.prompt.point(Space::Active)?.map(|point| point.y))
    }

    pub fn forget_past(&mut self) {
        self.0.drain(..self.0.len().saturating_sub(1));
    }

    pub fn prompted(&mut self, terminal: &Terminal) -> Result<()> {
        if terminal.active_screen()? != Screen::Primary {
            return Ok(());
        }
        self.0.pop_back_if(|last| last.started.is_none());
        if self.0.len() == KEPT {
            self.0.pop_front();
        }
        let here = Point::Active(cursor(terminal)?);
        self.0.push_back(Command {
            prompt: terminal.track_grid_ref(here)?,
            line: terminal.track_grid_ref(here)?,
            text: String::new(),
            started: None,
            took: None,
            failed: false,
        });
        Ok(())
    }

    /// The prompt is over, and what follows is typed.
    pub fn ready(&mut self, terminal: &Terminal) -> Result<()> {
        if let Some(last) = self.0.back_mut().filter(|last| last.started.is_none()) {
            last.line = terminal.track_grid_ref(Point::Active(cursor(terminal)?))?;
        }
        Ok(())
    }

    /// The command starts, with its text if the shell told.
    pub fn started(&mut self, terminal: &Terminal, command: String) -> Result<()> {
        if let Some(last) = self.0.back_mut().filter(|last| last.started.is_none()) {
            last.text = if command.is_empty() {
                typed(terminal, &last.line)?.unwrap_or_default()
            } else {
                command
            };
            last.started = Some(SystemTime::now());
        }
        Ok(())
    }

    pub fn finished(&mut self, code: Option<i32>) -> Option<Finished> {
        let last = self.0.back_mut().filter(|last| last.took.is_none())?;
        let took = last.started?.elapsed().unwrap_or_default();
        last.took = Some(took);
        last.failed = code.is_some_and(|code| code != 0 && code != INTERRUPTED);
        Some(Finished {
            text: last.text.clone(),
            took,
            failed: last.failed,
        })
    }

    /// The row of the closest command before or after a row.
    pub fn next_to(&self, from: u32, forwards: bool) -> Option<u32> {
        let mut rows = self.0.iter().filter_map(Command::row);
        if forwards {
            rows.find(|&row| row > from)
        } else {
            rows.rfind(|&row| row < from)
        }
    }

    /// The rows in sight with a command that failed.
    pub fn failed_in(&self, top: u32, rows: u32) -> Vec<u32> {
        let mut failed: Vec<u32> = self
            .0
            .iter()
            .rev()
            .filter_map(|command| Some((command.row()?, command.failed)))
            .take_while(|&(row, _)| row >= top)
            .filter(|&(row, failed)| failed && row < top + rows)
            .map(|(row, _)| row - top)
            .collect();
        failed.reverse();
        failed
    }

    pub fn pinned(&self, top: u32) -> Option<Pinned> {
        let mut after = u32::MAX;
        for command in self.0.iter().rev() {
            let Some(row) = command.row() else {
                break;
            };
            if row >= top {
                after = row;
                continue;
            }
            let started = command.started?;
            return (after.saturating_sub(top) >= LEAST_OUTPUT && !command.text.is_empty()).then(
                || Pinned {
                    text: command.text.clone(),
                    started,
                    took: command.took,
                },
            );
        }
        None
    }
}

/// What was typed after a prompt, once the shell starts to run it.
fn typed(terminal: &Terminal, line: &TrackedGridRef) -> Result<Option<String>> {
    let Some(start) = line.point(Space::Active)? else {
        return Ok(None);
    };
    let mut end = cursor(terminal)?;
    if end.y > start.y {
        end = Coordinate {
            x: terminal.cols()? - 1,
            y: end.y - 1,
        };
    }
    let selection = Selection::new(
        terminal,
        terminal.grid_ref(Point::Active(start))?,
        terminal.grid_ref(Point::Active(end))?,
        false,
    );
    Ok(Some(text_of(terminal, selection)?.trim().to_owned()))
}

pub fn text_of(terminal: &Terminal, selection: Selection<'_>) -> Result<String> {
    let mut formatter = Formatter::new(terminal)?;
    let text = formatter
        .set_selection(Some(selection))?
        .set_unwrap(true)?
        .format_alloc(None)?;
    Ok(words(&text))
}
