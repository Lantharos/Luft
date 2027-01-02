use adler::edit::{Document, Indent, Manners};
use adler::{App, Saved, command};

pub static SETTINGS: Saved<Settings> = Saved::new("settings");

/// How a Markdown document is shown.
#[adler::data]
#[derive(Clone, Copy)]
pub enum View {
    Write,
    Both,
    Read,
}

/// What the person set for every document.
#[adler::data]
#[derive(Clone)]
pub struct Settings {
    pub text_size: u32,
    pub wrap: bool,
    /// Whether new documents are indented with spaces instead of tabs, and how wide.
    pub spaces: bool,
    pub width: u8,
    pub view: View,
    /// Whether the files of the folder are beside the text.
    pub files: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            text_size: 14,
            wrap: false,
            spaces: false,
            width: 4,
            view: View::Write,
            files: true,
        }
    }
}

impl Settings {
    /// What a document is indented with, as far as it tells, and how wide that is.
    pub fn manners(&self, document: &Document) -> Manners {
        let usual = match self.spaces {
            true => Indent::Spaces(self.width),
            false => Indent::Tabs,
        };
        let indent = document.found_indent().unwrap_or(usual);
        Manners {
            tab_width: match indent {
                Indent::Spaces(width) => width,
                Indent::Tabs => self.width,
            },
            indent: Some(indent),
            ..Manners::default()
        }
    }
}

#[command]
pub fn change_settings(app: App, settings: Settings) {
    app.change(&SETTINGS, |known| *known = settings);
}
