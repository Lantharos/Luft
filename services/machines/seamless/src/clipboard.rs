//! Text on the clipboard, both ways. The desktop only shares its clipboard
//! with the app in focus, so it's read when a guest window gains focus and
//! offered when it has it.

use std::io::{ErrorKind, Read, Write};

use luft_machines::seamless::FromHost;
use smithay_client_toolkit::data_device_manager::WritePipe;
use smithay_client_toolkit::data_device_manager::data_source::CopyPasteSource;
use smithay_client_toolkit::reexports::calloop::PostAction;

use crate::state::Seamless;

const TEXT: [&str; 4] = [
    "text/plain;charset=utf-8",
    "UTF8_STRING",
    "text/plain",
    "STRING",
];

#[derive(Default)]
pub struct Clipboard {
    /// What Windows copied, until the desktop's clipboard holds it.
    waiting: Option<String>,
    source: Option<(CopyPasteSource, String)>,
    /// The text both sides last agreed on, so neither hears its own back.
    known: Option<String>,
}

impl Seamless {
    pub fn guest_copied(&mut self, text: String) {
        self.clipboard.known = Some(text.clone());
        self.clipboard.waiting = Some(text);
        self.offer_clipboard();
    }

    pub fn offer_clipboard(&mut self) {
        if self.input.focus.is_none() {
            return;
        }
        let (Some(device), Some(text)) = (
            self.input.data_device.as_ref(),
            self.clipboard.waiting.take(),
        ) else {
            return;
        };
        let source = self.data_devices.create_copy_paste_source(&self.qh, TEXT);
        source.set_selection(device, self.input.focus_serial);
        self.clipboard.source = Some((source, text));
    }

    pub fn send_clipboard(&self, mut pipe: WritePipe) {
        let Some((_, text)) = &self.clipboard.source else {
            return;
        };
        let text = text.clone();
        std::thread::spawn(move || {
            let _ = pipe.write_all(text.as_bytes());
        });
    }

    pub fn clipboard_taken(&mut self) {
        self.clipboard.source = None;
    }

    pub fn read_clipboard(&mut self) {
        if self.input.focus.is_none() {
            return;
        }
        let Some(offer) = self
            .input
            .data_device
            .as_ref()
            .and_then(|device| device.data().selection_offer())
        else {
            return;
        };
        let Some(mime) = offer.with_mime_types(|offered| {
            TEXT.into_iter()
                .find(|text| offered.iter().any(|mime| mime == text))
        }) else {
            return;
        };
        let Ok(pipe) = offer.receive(mime.to_owned()) else {
            return;
        };
        let mut text = Vec::new();
        let read = self.events.insert_source(pipe, move |(), pipe, state| {
            let mut chunk = [0; 8192];
            match (&**pipe).read(&mut chunk) {
                Ok(0) => {
                    state.host_copied(String::from_utf8_lossy(&text).into_owned());
                    PostAction::Remove
                }
                Ok(count) => {
                    text.extend_from_slice(&chunk[..count]);
                    PostAction::Continue
                }
                Err(error) if error.kind() == ErrorKind::Interrupted => PostAction::Continue,
                Err(_) => PostAction::Remove,
            }
        });
        if let Err(error) = read {
            eprintln!("The clipboard couldn't be read: {error}");
        }
    }

    fn host_copied(&mut self, text: String) {
        if self.clipboard.known.as_ref() != Some(&text) {
            self.clipboard.known = Some(text.clone());
            self.say(&FromHost::Clipboard { text });
        }
    }
}
