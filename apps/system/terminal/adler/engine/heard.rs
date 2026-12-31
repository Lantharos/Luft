//! What the program in a terminal asks of it, other than showing text.

use libghostty_vt::Terminal;
use libghostty_vt::effect::{
    ClipboardRead, ClipboardReadError, ClipboardReplyContent, ClipboardWrite, DesktopNotification,
    OnBell, OnClipboardRead, OnClipboardWrite, OnColorScheme, OnDesktopNotification,
    OnProgressReport, OnPtyWrite, OnSemanticPrompt, OnSize, OnXtversion, ProgressReport,
    ProgressState, PromptKind, Replied, SemanticPrompt, SemanticPromptKind,
};
use libghostty_vt::error::Result;
use libghostty_vt::report::{ColorScheme, SizeReportSize};

use super::{Clipboard, Happening, Size};

pub const PLAIN_TEXT: &[u8] = b"text/plain";

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Progress {
    None,
    /// How much is done, out of one.
    Done(f32),
    /// Busy, without saying for how long.
    Busy,
}

/// Where the shell is with a command.
#[derive(Debug, PartialEq)]
pub enum Mark {
    Prompt,
    Input,
    Started(String),
    Finished(Option<i32>),
}

pub struct Heard {
    pub replies: Vec<u8>,
    pub happenings: Vec<Happening>,
    pub marks: Vec<Mark>,
    pub progress: Progress,
    pub size: Size,
    pub dark: bool,
    pub clipboard: Clipboard,
    pub clipboard_reads: bool,
}

impl Heard {
    pub fn listen(self, terminal: &mut Terminal<'_>) -> Result<()> {
        terminal
            .register_effects(self)?
            .with_on_pty_write()?
            .with_on_bell()?
            .with_on_xtversion()?
            .with_on_color_scheme()?
            .with_on_size()?
            .with_on_clipboard_write()?
            .with_on_clipboard_read()?
            .with_on_desktop_notification()?
            .with_on_progress_report()?
            .with_on_semantic_prompt()?;
        Ok(())
    }
}

pub fn scheme(dark: bool) -> ColorScheme {
    if dark {
        ColorScheme::Dark
    } else {
        ColorScheme::Light
    }
}

pub fn words(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

impl OnPtyWrite for Heard {
    fn on_pty_write<'t>(&mut self, _: &'t Terminal<'_>, reply: &'t [u8]) {
        self.replies.extend_from_slice(reply);
    }
}

impl OnBell for Heard {
    fn on_bell(&mut self, _: &Terminal<'_>) {
        self.happenings.push(Happening::Bell);
    }
}

impl OnXtversion for Heard {
    fn on_xtversion<'t>(&mut self, _: &'t Terminal<'_>) -> Option<&'t [u8]> {
        Some(concat!("Luft Terminal ", env!("CARGO_PKG_VERSION")).as_bytes())
    }
}

impl OnColorScheme for Heard {
    fn on_color_scheme(&mut self, _: &Terminal<'_>) -> Option<ColorScheme> {
        Some(scheme(self.dark))
    }
}

impl OnSize for Heard {
    fn on_size(&mut self, _: &Terminal<'_>) -> Option<SizeReportSize> {
        Some(SizeReportSize {
            rows: self.size.rows,
            columns: self.size.columns,
            cell_width: self.size.cell[0],
            cell_height: self.size.cell[1],
        })
    }
}

impl OnClipboardWrite for Heard {
    fn on_clipboard_write<'t>(
        &mut self,
        _: &'t Terminal<'_>,
        write: ClipboardWrite<'t>,
    ) -> Replied {
        let text = write
            .contents()
            .find(|content| content.mime.starts_with(PLAIN_TEXT) && !content.data.is_empty())
            .map(|content| words(content.data));
        self.happenings.extend(text.map(Happening::Copied));
        write.reply(Ok(())).finish()
    }
}

impl OnClipboardRead for Heard {
    fn on_clipboard_read<'t>(&mut self, _: &'t Terminal<'_>, read: ClipboardRead<'t>) -> Replied {
        if !self.clipboard_reads && !read.granted() {
            return read.reply(Err(ClipboardReadError::Denied)).finish();
        }
        match (self.clipboard)() {
            Some(text) => {
                let text = [ClipboardReplyContent::new(PLAIN_TEXT, text.as_bytes())];
                read.reply(Ok(&text)).finish()
            }
            None => read.reply(Err(ClipboardReadError::Busy)).finish(),
        }
    }
}

impl OnDesktopNotification for Heard {
    fn on_desktop_notification<'t>(
        &mut self,
        _: &'t Terminal<'_>,
        notification: DesktopNotification<'t>,
    ) {
        self.happenings.push(Happening::Notified {
            title: words(notification.title()),
            body: words(notification.body()),
        });
    }
}

impl OnProgressReport for Heard {
    fn on_progress_report<'t>(&mut self, _: &'t Terminal<'_>, report: ProgressReport<'t>) {
        self.progress = match (report.state(), report.progress()) {
            (Ok(ProgressState::Set | ProgressState::Pause), Some(percent)) => {
                Progress::Done(f32::from(percent) / 100.0)
            }
            (Ok(ProgressState::Indeterminate), _) => Progress::Busy,
            _ => Progress::None,
        };
    }
}

impl OnSemanticPrompt for Heard {
    fn on_semantic_prompt<'t>(&mut self, _: &'t Terminal<'_>, step: SemanticPrompt<'t>) {
        let mark = match step.kind() {
            Ok(SemanticPromptKind::PromptStart)
                if matches!(step.prompt_kind(), Ok(PromptKind::Primary)) =>
            {
                Mark::Prompt
            }
            Ok(SemanticPromptKind::InputStart) => Mark::Input,
            Ok(SemanticPromptKind::OutputStart) => Mark::Started(words(step.command())),
            Ok(SemanticPromptKind::CommandEnd) => Mark::Finished(step.exit_code()),
            _ => return,
        };
        self.marks.push(mark);
    }
}
