use std::os::fd::{AsFd, BorrowedFd};
use std::os::unix::net::UnixStream;

use rustix::net::{RecvFlags, recv};
use sushi::ask::menu::{DETAILS, MenuFile};
use sushi::scene::Menu;
use sushi::scene::panels::menu;
use sushi::terminal::Key;

pub struct Shown {
    pub menu: Menu,
    ids: Vec<String>,
    pub waiting: UnixStream,
}

impl Shown {
    pub fn new(file: MenuFile, waiting: UnixStream) -> Self {
        let (ids, choices) = file
            .choices
            .into_iter()
            .map(|choice| (choice.id, choice.label))
            .unzip();
        Self {
            menu: Menu {
                title: file.title,
                reason: file.reason,
                choices,
                selected: 0,
                details: menu::wrap(file.details.iter().map(String::as_str)),
                reading: None,
            },
            ids,
            waiting,
        }
    }

    pub fn press(&mut self, keys: &[Key], visible: usize) -> Option<String> {
        for key in keys {
            match self.menu.reading {
                Some(first) => self.scroll(key, first, visible),
                None => {
                    if let Some(id) = self.choose(key) {
                        return Some(id);
                    }
                }
            }
        }
        None
    }

    fn scroll(&mut self, key: &Key, first: usize, visible: usize) {
        let last = self.menu.details.len().saturating_sub(visible);
        let page = visible.saturating_sub(1).max(1);
        self.menu.reading = match key {
            Key::Up => Some(first.saturating_sub(1)),
            Key::Down => Some((first + 1).min(last)),
            Key::PageUp => Some(first.saturating_sub(page)),
            Key::PageDown | Key::Text(' ') => Some((first + page).min(last)),
            Key::Home => Some(0),
            Key::End => Some(last),
            Key::Escape | Key::Enter | Key::Erase => None,
            _ => Some(first),
        };
    }

    fn choose(&mut self, key: &Key) -> Option<String> {
        let last = self.ids.len().saturating_sub(1);
        let selected = &mut self.menu.selected;
        match key {
            Key::Up => *selected = selected.saturating_sub(1),
            Key::Down => *selected = (*selected + 1).min(last),
            Key::Home => *selected = 0,
            Key::End => *selected = last,
            Key::Enter if self.ids[*selected] == DETAILS => self.menu.reading = Some(0),
            Key::Enter => return Some(self.ids[*selected].clone()),
            _ => {}
        }
        None
    }

    pub fn abandoned(&self) -> bool {
        hung_up(&self.waiting)
    }
}

impl AsFd for Shown {
    fn as_fd(&self) -> BorrowedFd<'_> {
        self.waiting.as_fd()
    }
}

/// Whether whoever asked for something on the splash is gone.
pub fn hung_up(stream: &UnixStream) -> bool {
    let mut byte = [0u8; 1];
    matches!(
        recv(stream, &mut byte[..], RecvFlags::PEEK | RecvFlags::DONTWAIT),
        Ok((0, _))
    )
}
