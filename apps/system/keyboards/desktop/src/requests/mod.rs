mod files;
mod layouts;
mod methods;
mod typing;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{Keyboards, characters};

/// Something to do for the person, which can take a while or fail.
#[derive(Deserialize)]
#[serde(tag = "about", rename_all = "camelCase")]
pub enum Request {
    Characters,
    Layouts(layouts::Request),
    Methods(methods::Request),
    Typing(typing::Request),
}

type Answer = Result<Value, String>;

fn answer(value: impl Serialize) -> Answer {
    serde_json::to_value(value).map_err(|error| error.to_string())
}

impl Keyboards {
    /// Does what’s asked after everything of its kind that was asked before, and hands over the answer.
    pub fn carry_out(&self, request: Request, done: impl FnOnce(Answer) + Send + 'static) {
        match request {
            Request::Characters => self.shelf.send(|_| done(answer(characters::all()))),
            Request::Layouts(request) => layouts::carry_out(self, request, done),
            Request::Methods(request) => methods::carry_out(self, request, done),
            Request::Typing(request) => self
                .typing
                .send(move |typing| done(typing::carry_out(typing, request))),
        }
    }
}
