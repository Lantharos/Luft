use std::cell::RefCell;

use adler::{App, State, command};
use keyboards_lib::layout::Layout;
use keyboards_lib::method::Method;
use keyboards_lib::{TryLayout, TryMethod, Typed};

pub fn manage(app: &App) {
    app.manage(RefCell::new(TryLayout::default()));
    app.manage(RefCell::new(TryMethod::default()));
}

/// Types with this layout from now on, as if no key was held.
#[command]
pub fn try_layout(trying: State<RefCell<TryLayout>>, layout: Layout) -> Result<(), String> {
    trying.borrow_mut().load(&layout)
}

/// What a key types, which is nothing when it’s let go.
#[command]
pub fn type_key(trying: State<RefCell<TryLayout>>, key: String, down: bool) -> String {
    trying.borrow_mut().key(&key, down)
}

/// Types with this input method from now on, from the start.
#[command]
pub fn try_method(trying: State<RefCell<TryMethod>>, method: Method) {
    trying.borrow_mut().load(&method);
}

/// Presses a key after the text `before`: one that types `text`, or else the one named `keysym`.
#[command]
pub fn type_with_method(
    trying: State<RefCell<TryMethod>>,
    before: String,
    text: Option<String>,
    keysym: Option<String>,
) -> Result<Typed, String> {
    trying
        .borrow_mut()
        .press(&before, text.as_deref(), keysym.as_deref())
}

/// Takes one of the choices that are shown.
#[command]
pub fn pick_candidate(trying: State<RefCell<TryMethod>>, index: usize) -> Result<Typed, String> {
    trying.borrow_mut().pick(index)
}
