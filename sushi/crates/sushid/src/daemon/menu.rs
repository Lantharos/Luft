use std::os::unix::net::UnixStream;
use std::path::Path;

use sushi::ask::menu::MenuFile;
use sushi::ask::question::QuestionFile;
use sushi::ipc::control::Answer;
use sushi::terminal::Terminal;

use crate::menu::Shown;
use crate::unlock::Unlock;

use super::requests::reply;
use super::{Daemon, UNTIL_NEXT};

impl Daemon {
    pub(super) fn show_menu(&mut self, path: &Path, stream: UnixStream) {
        match MenuFile::load(path) {
            Ok(file) => {
                let Some(stream) = self.make_room(stream) else {
                    return;
                };
                eprintln!("Showing \"{}\"", file.title);
                let now = self.now();
                self.look.loader.fade_to(0.0, now);
                self.look.logo.fade_to(0.0, now);
                self.look.menu.fade_to(1.0, now);
                self.fading_menu = None;
                self.menu = Some(Shown::new(file, stream));
            }
            Err(error) => reply(
                stream,
                &format!("Couldn't read {}: {error}", path.display()),
            ),
        }
    }

    pub(super) fn show_question(&mut self, path: &Path, stream: UnixStream) {
        match QuestionFile::load(path) {
            Ok(file) => {
                if let Some(stream) = self.make_room(stream) {
                    self.open_prompt(Unlock::question(file, stream, self.now()));
                }
            }
            Err(error) => reply(
                stream,
                &format!("Couldn't read {}: {error}", path.display()),
            ),
        }
    }

    fn make_room(&mut self, stream: UnixStream) -> Option<UnixStream> {
        self.reclaim();
        if self.screen.is_none() && self.held.is_none() {
            let _ = Answer::NoDisplay.send(&stream);
            return None;
        }
        self.dismiss_notice("ok");
        self.dismiss_menu(&Answer::Back);
        if self.unlock.is_some() {
            self.close_prompt();
        }
        self.take_terminal();
        if let Some(terminal) = &self.terminal {
            let _ = terminal.listen();
        }
        Some(stream)
    }

    pub(super) fn answer_menu(&mut self) {
        if self.menu.as_ref().is_some_and(Shown::abandoned) {
            eprintln!("Nothing waits for an answer to the menu any more");
            self.dismiss_menu(&Answer::Back);
            return;
        }
        let keys = self
            .terminal
            .as_mut()
            .map(Terminal::keys)
            .unwrap_or_default();
        if keys.is_empty() {
            return;
        }
        let visible = self
            .screen
            .as_ref()
            .map_or(1, |screen| screen.details_lines());
        let chosen = self
            .menu
            .as_mut()
            .and_then(|shown| shown.press(&keys, visible));
        if let Some(id) = chosen {
            self.dismiss_menu(&Answer::Chose(id));
        }
    }

    fn dismiss_menu(&mut self, answer: &Answer) {
        let Some(shown) = self.menu.take() else {
            return;
        };
        let now = self.now();
        if let Some(terminal) = &self.terminal {
            terminal.stop_listening();
        }
        self.look.menu.fade_to(0.0, now);
        self.look.logo.fade_to(1.0, now + UNTIL_NEXT);
        self.settle_loader(now + UNTIL_NEXT);
        let _ = answer.send(&shown.waiting);
        self.fading_menu = Some(shown.menu);
    }
}
