mod layout;
mod method;

use layout::TryLayout;
pub use method::Press;
use method::TryMethod;

/// What the fields to try a layout and an input method type with.
#[derive(Default)]
pub struct Typing {
    pub layout: TryLayout,
    pub method: TryMethod,
}
