//! Seamless windows: what a Windows machine's guest agent and the helper
//! that shows its windows on the desktop say to each other, one JSON value
//! per line each way. Pixels don't travel here: the agent draws each window
//! into the memory the machine shares with this computer and says where.

use serde::{Deserialize, Serialize};

/// The prefix of the desktop file ids of a machine's apps and windows.
pub const APP_ID_PREFIX: &str = "com.lantharos.Machines";

/// The desktop file id that a machine's windows of `app` carry as their
/// app id, so the desktop shows them as that app. Windows that belong to no
/// app the machine lists go under the machine itself.
pub fn app_id(machine: &str, app: Option<&str>) -> String {
    match app {
        Some(app) => format!("{APP_ID_PREFIX}.{machine}.a{:016x}", fnv1a(app.as_bytes())),
        None => format!("{APP_ID_PREFIX}.{machine}"),
    }
}

fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// A window on the machine's screen, in its pixels.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Surface {
    pub id: u64,
    /// The window it belongs to: the one a dialog is for, or the one a menu
    /// or tooltip opened from.
    pub parent: Option<u64>,
    /// Menus, tooltips and lists that drop down, placed beside their parent.
    pub popup: bool,
    pub app: Option<String>,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub minimized: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Edge {
    Top,
    Bottom,
    Left,
    Right,
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

/// What is under a point of a window, as the window itself answers.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Area {
    Content,
    TitleBar,
    Edge { edge: Edge },
    Minimize,
    Maximize,
    Close,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Cursor {
    Hidden,
    /// A pointer every desktop has, by its cursor-shape protocol name.
    Shape {
        name: String,
    },
    /// One the app drew: premultiplied BGRA pixels, base64.
    Image {
        width: u32,
        height: u32,
        hot_x: u32,
        hot_y: u32,
        pixels: String,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Button {
    Left,
    Middle,
    Right,
    Back,
    Forward,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FromGuest {
    /// The machine's screen, and how much it enlarges what it draws, in percent.
    Screen {
        width: u32,
        height: u32,
        scale: u32,
    },
    Shown {
        window: Surface,
    },
    Changed {
        window: Surface,
    },
    Hidden {
        id: u64,
    },
    /// The window Windows types into now.
    Focused {
        id: u64,
    },
    /// A window's picture is in the shared memory at `offset`, laid out as
    /// premultiplied BGRA rows `stride` bytes apart. `damage` says what
    /// changed since the last picture the helper got of it.
    Frame {
        id: u64,
        offset: u64,
        width: u32,
        height: u32,
        stride: u32,
        damage: Vec<Rect>,
    },
    Cursor {
        cursor: Cursor,
    },
    /// The answer to `FromHost::Point`.
    Area {
        id: u64,
        serial: u32,
        area: Area,
    },
    Clipboard {
        text: String,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FromHost {
    /// The helper can show one more picture of the window.
    Want {
        id: u64,
    },
    /// The desktop is done with the picture at `offset`.
    Release {
        id: u64,
        offset: u64,
    },
    /// The pointer is at a point of the window, in its pixels.
    Pointer {
        id: u64,
        x: f64,
        y: f64,
    },
    Button {
        button: Button,
        pressed: bool,
    },
    /// Wheel turns, 120 to a notch, positive away from the person.
    Scroll {
        vertical: i32,
        horizontal: i32,
    },
    /// A key by its scan code, as a PC keyboard sends it.
    Key {
        scancode: u16,
        extended: bool,
        pressed: bool,
    },
    /// Asks what is under a point of the window, for deciding whether a
    /// press there moves or resizes it.
    Point {
        id: u64,
        x: f64,
        y: f64,
        serial: u32,
    },
    Resize {
        id: u64,
        width: u32,
        height: u32,
    },
    Close {
        id: u64,
    },
    Focus {
        id: u64,
    },
    /// None of the machine's windows has the keyboard anymore.
    Blur,
    Scale {
        percent: u32,
    },
    Clipboard {
        text: String,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_get_stable_desktop_ids_and_unknown_windows_the_machines() {
        let notepad = app_id(
            "dfdara8fr2",
            Some("Microsoft.WindowsNotepad_8wekyb3d8bbwe!App"),
        );
        assert!(notepad.starts_with("com.lantharos.Machines.dfdara8fr2.a"));
        assert_eq!(
            notepad.len(),
            "com.lantharos.Machines.dfdara8fr2.a".len() + 16
        );
        assert_ne!(
            notepad,
            app_id("dfdara8fr2", Some("Microsoft.Windows.Explorer"))
        );
        assert_eq!(
            app_id("dfdara8fr2", None),
            "com.lantharos.Machines.dfdara8fr2"
        );
    }
}
