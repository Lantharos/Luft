use sabine::AppEvent;

/// Whether there's a keyboard to type on: the computer's own while it isn't
/// folded into a tablet, or one plugged in or paired.
pub const KEYBOARD_CHANGED: AppEvent<bool> = AppEvent::new("appearance.keyboard");

const KESTREL: &str = "com.lantharos.luft";
const KEYBOARD: &str = "keyboard-attached";

pub fn attached(values: &super::Values) -> bool {
    values.get::<bool>(KESTREL, KEYBOARD).unwrap_or(true)
}

pub fn changed(namespace: &str, key: &str) -> bool {
    namespace == KESTREL && key == KEYBOARD
}
