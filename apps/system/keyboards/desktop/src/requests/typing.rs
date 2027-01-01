use serde::Deserialize;

use super::{Answer, answer};
use crate::layout::Layout;
use crate::method::definition::Method;
use crate::typing::{Press, Typing};

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    /// Types with this layout from now on.
    Layout {
        layout: Layout,
    },
    Key {
        key: String,
        down: bool,
    },
    /// Types with this input method from now on.
    Method {
        method: Method,
    },
    Press(Press),
    Pick {
        index: usize,
    },
}

pub fn carry_out(typing: &mut Typing, request: Request) -> Answer {
    match request {
        Request::Layout { layout } => answer(typing.layout.load(&layout)?),
        Request::Key { key, down } => answer(typing.layout.key(&key, down)),
        Request::Method { method } => {
            typing.method.load(&method);
            answer(())
        }
        Request::Press(press) => answer(typing.method.press(press)?),
        Request::Pick { index } => answer(typing.method.pick(index)?),
    }
}
