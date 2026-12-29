mod ask;
mod words;

use std::os::unix::net::UnixStream;

use luft_recovery_key::{Reading, WORDS};
use sushi::ask::question::{Kind, QuestionFile};
use sushi::ipc::control::Answer;
use sushi::ipc::password::{PasswordRequests, Request, Secret};
use sushi::scene::Prompt;
use sushi::terminal::{Key, Terminal};

use crate::menu::hung_up;
use ask::Ask;
use words::Words;

const MISTYPED: &str = "One of the words isn't right. Check them against your recovery key.";
const GO_BACK: &str = "Press Esc to go back";

enum Asker {
    System(Request, Ask),
    Question(QuestionFile, UnixStream),
}

pub struct Unlock {
    asker: Asker,
    secret: Secret,
    rejected: Option<String>,
    caps_lock: bool,
    incomplete: bool,
    pub prompt: Prompt,
}

#[derive(Default)]
pub struct Answered {
    last: Option<(String, Ask)>,
}

impl Answered {
    fn record(&mut self, request: &Request, ask: &Ask) {
        self.last = Some((request.id.clone(), ask.clone()));
    }

    fn rejects(&self, request: &Request, ask: &Ask) -> bool {
        self.last
            .as_ref()
            .is_some_and(|(id, last)| *id == request.id && last == ask)
    }
}

impl Asker {
    fn accepts_recovery_key(&self) -> bool {
        match self {
            Self::System(_, ask) => ask.accepts_recovery_key(),
            Self::Question(question, _) => question.kind == Kind::RecoveryKey,
        }
    }

    fn wants_only_a_recovery_key(&self) -> bool {
        match self {
            Self::System(_, ask) => ask.wants_only_a_recovery_key(),
            Self::Question(question, _) => question.kind == Kind::RecoveryKey,
        }
    }

    fn wants_a_name(&self) -> bool {
        matches!(self, Self::Question(question, _) if question.kind == Kind::Name)
    }

    fn answer(&self, secret: Secret, answered: &mut Answered) {
        match self {
            Self::System(request, ask) => {
                let _ = request.answer(&secret);
                answered.record(request, ask);
            }
            Self::Question(_, waiting) => {
                let _ = Answer::Typed(secret).send(waiting);
            }
        }
    }
}

impl Unlock {
    pub fn next(requests: &PasswordRequests, answered: &Answered, now: f32) -> Option<Self> {
        let request = requests.pending().into_iter().next()?;
        let ask = Ask::of(&request);
        let copy = ask.copy();
        let rejected = answered
            .rejects(&request, &ask)
            .then(|| copy.rejected.to_owned());
        let prompt = Prompt {
            title: copy.title,
            placeholder: copy.placeholder.to_owned(),
            ..Prompt::default()
        };
        Some(Self::new(
            Asker::System(request, ask),
            prompt,
            rejected,
            now,
        ))
    }

    pub fn question(question: QuestionFile, waiting: UnixStream, now: f32) -> Self {
        let prompt = Prompt {
            title: question.title.clone(),
            placeholder: question.placeholder.clone(),
            marked: true,
            ..Prompt::default()
        };
        let rejected = question.rejected.clone();
        Self::new(Asker::Question(question, waiting), prompt, rejected, now)
    }

    fn new(asker: Asker, prompt: Prompt, rejected: Option<String>, now: f32) -> Self {
        let mut unlock = Self {
            prompt: Prompt {
                shake_started: rejected.as_ref().map(|_| now),
                ..prompt
            },
            asker,
            secret: Secret::default(),
            rejected,
            caps_lock: false,
            incomplete: false,
        };
        unlock.refresh();
        unlock
    }

    fn words_note(&self, words: Words) -> (String, f32) {
        match words {
            Words {
                unknown: Some(index),
                ..
            } => (
                format!(
                    "Word {} isn't a recovery key word. Check how it's spelled.",
                    index + 1
                ),
                1.0,
            ),
            Words {
                holds: Some(true), ..
            } => ("Press Enter to unlock".to_owned(), 0.7),
            Words {
                holds: Some(false), ..
            } => (MISTYPED.to_owned(), 1.0),
            Words { typed: 0, .. } => (
                "Type the first 4 letters of each word, then press Space".to_owned(),
                0.5,
            ),
            Words { typed, .. } if self.incomplete => (
                format!("{typed} of {WORDS} words. Type the rest first."),
                1.0,
            ),
            Words { typed, .. } => (format!("{typed} of {WORDS} words"), 0.5),
        }
    }

    fn reads_words(&self) -> bool {
        self.asker.wants_only_a_recovery_key() && !words::is_passphrase(self.secret.bytes())
    }

    fn refresh(&mut self) {
        let reads_words = self.reads_words();
        self.prompt.typed = self.secret.characters();
        self.prompt.text = self
            .asker
            .wants_a_name()
            .then(|| self.secret.text().to_owned());
        self.prompt.key = reads_words.then(|| words::shown(self.secret.bytes()));
        self.prompt.note = if let Some(rejected) = &self.rejected {
            Some((rejected.clone(), 1.0))
        } else if self.caps_lock && !reads_words {
            Some(("Caps Lock is on".to_owned(), 0.7))
        } else if reads_words {
            Some(self.words_note(words::read(self.secret.bytes())))
        } else {
            matches!(self.asker, Asker::Question(..)).then(|| (GO_BACK.to_owned(), 0.5))
        };
    }

    fn ready_to_answer(&self) -> bool {
        if self.reads_words() {
            return matches!(
                luft_recovery_key::read(self.secret.bytes()),
                Reading::Key(_)
            );
        }
        matches!(self.asker, Asker::System(..)) || self.secret.characters() > 0
    }

    fn next_word(&mut self) {
        if words::can_move_on(self.secret.bytes()) {
            self.secret.push(' ');
        }
    }

    pub fn is_live(&self) -> bool {
        match &self.asker {
            Asker::System(request, _) => request.is_live(),
            Asker::Question(_, waiting) => !hung_up(waiting),
        }
    }

    pub fn set_caps_lock(&mut self, on: bool) {
        if self.caps_lock != on {
            self.caps_lock = on;
            self.refresh();
        }
    }

    pub fn type_keys(
        &mut self,
        terminal: &mut Terminal,
        answered: &mut Answered,
        now: f32,
    ) -> bool {
        let keys = terminal.keys();
        if keys.is_empty() {
            return false;
        }
        let only_a_key = self.asker.wants_only_a_recovery_key();
        for key in keys {
            match key {
                Key::Text(' ') | Key::Tab if only_a_key => {
                    self.incomplete = false;
                    self.next_word();
                }
                Key::Text(character) => {
                    self.incomplete = false;
                    self.secret.push(character);
                }
                Key::Erase => {
                    self.incomplete = false;
                    self.secret.pop();
                }
                Key::Clear => {
                    self.incomplete = false;
                    self.secret.clear();
                }
                Key::Enter if !self.ready_to_answer() => {
                    self.incomplete = true;
                    self.prompt.shake_started = Some(now);
                }
                Key::Enter => {
                    if self.asker.accepts_recovery_key() {
                        self.secret.tidy_recovery_key();
                    }
                    self.asker
                        .answer(std::mem::take(&mut self.secret), answered);
                    return true;
                }
                Key::Escape => {
                    if let Asker::Question(_, waiting) = &self.asker {
                        let _ = Answer::Back.send(waiting);
                        return true;
                    }
                }
                _ => {}
            }
        }
        if self.secret.characters() > 0 {
            self.rejected = None;
        }
        self.refresh();
        false
    }
}
