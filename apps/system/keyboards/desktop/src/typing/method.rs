use luft_i18n::t;
use serde::Serialize;
use specta::Type;
use xkbcommon::xkb;

use crate::engine::{Engine, Input, Learned, Response, Session};
use crate::l10n::L10N;
use crate::method::definition::Method;

/// Types with an input method as it is right now. What it learns meanwhile isn’t kept.
#[derive(Default)]
pub struct TryMethod {
    engine: Option<Engine>,
    session: Session,
    learned: Learned,
}

/// What an input method made of a key.
#[derive(Serialize, Type)]
pub struct Typed {
    /// Whether the key was for the input method, and does nothing else.
    handled: bool,
    commit: String,
    preedit: String,
    /// The choices there’s room for.
    candidates: Vec<String>,
    selected: usize,
    first: usize,
    total: usize,
}

impl TryMethod {
    pub fn load(&mut self, method: &Method) {
        self.engine = Some(Engine::new(method));
        self.session.reset();
    }

    /// Presses a key after the text `before`: one that types `text`, or else the one named `keysym`.
    pub fn press(
        &mut self,
        before: &str,
        text: Option<&str>,
        keysym: Option<&str>,
    ) -> Result<Typed, String> {
        self.with(|engine, session, learned| {
            session.surrounding(before);
            let input = match (text.and_then(|text| text.chars().next()), keysym) {
                (Some(character), _) => Input::from_text(character, engine.compose()),
                (None, Some(name)) => Input::from_keysym(
                    xkb::keysym_from_name(name, xkb::KEYSYM_NO_FLAGS),
                    engine.compose(),
                ),
                (None, None) => Input::Other,
            };
            session.feed(engine, learned, input)
        })
    }

    /// Takes one of the choices that are shown.
    pub fn pick(&mut self, index: usize) -> Result<Typed, String> {
        self.with(|engine, session, learned| {
            let first = session.cursor() - session.cursor() % engine.page();
            session.pick(engine, learned, first + index)
        })
    }

    fn with(
        &mut self,
        act: impl FnOnce(&Engine, &mut Session, &mut Learned) -> Response,
    ) -> Result<Typed, String> {
        let Self {
            engine,
            session,
            learned,
        } = self;
        let engine = engine
            .as_ref()
            .ok_or_else(|| t!(L10N, "keyboards-method-nothing-to-try"))?;
        let response = act(engine, session, learned);
        let page = engine.page();
        let first = session.cursor() - session.cursor() % page;
        let candidates = session.candidates();
        Ok(Typed {
            handled: response.handled,
            commit: response.commit,
            preedit: session.preedit(engine),
            candidates: candidates
                .iter()
                .skip(first)
                .take(page)
                .map(|candidate| candidate.text.clone())
                .collect(),
            selected: session.cursor() - first,
            first,
            total: candidates.len(),
        })
    }
}
