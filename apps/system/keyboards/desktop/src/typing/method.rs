use luft_i18n::t;
use serde::{Deserialize, Serialize};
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

#[derive(Deserialize)]
pub struct Press {
    keysym: Option<String>,
    text: Option<String>,
    before: String,
}

#[derive(Serialize)]
pub struct Shown {
    handled: bool,
    commit: String,
    preedit: String,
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

    pub fn press(
        &mut self,
        Press {
            keysym,
            text,
            before,
        }: Press,
    ) -> Result<Shown, String> {
        self.with(|engine, session, learned| {
            session.surrounding(&before);
            let input = match (text.and_then(|text| text.chars().next()), keysym) {
                (Some(character), _) => Input::from_text(character, engine.compose()),
                (None, Some(name)) => Input::from_keysym(
                    xkb::keysym_from_name(&name, xkb::KEYSYM_NO_FLAGS),
                    engine.compose(),
                ),
                (None, None) => Input::Other,
            };
            session.feed(engine, learned, input)
        })
    }

    /// Takes one of the choices that are shown.
    pub fn pick(&mut self, index: usize) -> Result<Shown, String> {
        self.with(|engine, session, learned| {
            let first = session.cursor() - session.cursor() % engine.page();
            session.pick(engine, learned, first + index)
        })
    }

    fn with(
        &mut self,
        act: impl FnOnce(&Engine, &mut Session, &mut Learned) -> Response,
    ) -> Result<Shown, String> {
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
        Ok(Shown {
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
