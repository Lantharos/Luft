use std::ffi::OsString;
use std::path::PathBuf;

use clap::{Parser, Subcommand, ValueEnum};

use crate::target::Target;

fn color(value: &str) -> Result<u32, String> {
    if value == "default" {
        return Ok(u32::MAX);
    }
    let hex = value.strip_prefix('#').unwrap_or(value);
    if hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return u32::from_str_radix(hex, 16).map_err(|e| e.to_string());
    }
    Err("Choose a six-digit RGB color or default".into())
}

const ABOUT: &str = "See and use windows on Luft";

const DETAILS: &str = "\
How it works:
  h=$(tandem run --wait-window -- cargo run)   start a program in the agent workspace
  tandem observe $h                            save a PNG and print its path and controls
  tandem click $h 120 40                       click where the picture shows something
  tandem type $h 'Hello'
  tandem key $h ctrl+s
  tandem key $h alt+tab --hold 2               keep alt held for 2 seconds after pressing tab
  tandem stop $h                               close it, or it closes when the program quits
  tandem finish                                let go of the desktop once your work is done

tandem run opens apps on the agent workspace. Apps share your account and profiles.
Use --nested for a separate display and runtime, or --here for the current desktop.

WINDOW picks a window:
  HANDLE       the focused, or else the newest, window of a program started with tandem run
  HANDLE:ID    a specific window from tandem list HANDLE
  42           a desktop window id from tandem list
  focused      the focused window on the person's screen
  app:ID       the top-most window of an app, such as app:org.gnome.TextEditor
  title:TEXT   the top-most window whose title contains TEXT

The person at the computer can allow access for the session or remember their choice. They can
revoke access in the privacy menu. A declined request stays declined until the program quits.
Locking the screen or opening a system prompt pauses access.

X and Y are pixels of the window's picture, the PNG that tandem capture saves: 0 0 is its top left
corner. The picture includes the window's open menus and dialogs.";

#[derive(Parser)]
#[command(name = "tandem", version, about = ABOUT, after_help = DETAILS)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Action,
}

#[derive(Subcommand)]
pub enum Action {
    /// Serve Tandem tools over MCP on standard input and output
    Mcp,
    /// Save a screenshot and print its path and window details as JSON
    Observe { window: Target },
    /// Bring a window to the front on its display
    Focus { window: Target },
    /// Move a desktop window to the agent workspace
    Handoff { window: Target },
    /// Move a handed-off window back to its original workspace
    Return { window: Target },
    /// Outline a region of a window in screenshot pixels
    Mark {
        window: Target,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    },
    /// Circle a region between opposite corners
    Circle {
        window: Target,
        x: i32,
        y: i32,
        to_x: i32,
        to_y: i32,
    },
    /// Draw an arrow from one point to another
    Arrow {
        window: Target,
        x: i32,
        y: i32,
        to_x: i32,
        to_y: i32,
    },
    /// Draw a line through a series of X Y pairs
    Stroke {
        window: Target,
        #[arg(num_args=4..=512,required=true)]
        points: Vec<i32>,
    },
    /// Put a short message at a point
    Label {
        window: Target,
        x: i32,
        y: i32,
        text: String,
    },
    /// Show a message beside the agent pointer
    Say { window: Target, text: String },
    /// Set the agent’s cursor, glow and annotation color for this session (RRGGBB or default)
    Color {
        #[arg(value_parser = color)]
        rgb: u32,
    },
    /// Show a short message on the main screen, even from another workspace
    Caption {
        text: String,
        /// Attach to a window instead of the desktop
        #[arg(long)]
        window: Option<Target>,
        /// Place above the window, or just inside when there is no room
        #[arg(long, requires = "window", conflicts_with = "at")]
        above: bool,
        /// Top left in desktop logical coordinates or window screenshot pixels
        #[arg(long,num_args=2,value_names=["X","Y"],allow_negative_numbers=true)]
        at: Vec<i32>,
    },
    /// Remove the annotation
    Clear { window: Target },
    /// Read accessible controls or capture the window when no tree is available
    Inspect { window: Target },
    /// Click the current centre of an accessible control by ID
    Activate { window: Target, id: String },
    /// List windows, top-most first, with what you may do with each
    List {
        /// Ask to include personal desktop windows
        #[arg(long, conflicts_with = "handle")]
        desktop: bool,
        /// Only the windows of the program started as HANDLE
        handle: Option<String>,
        /// Print JSON instead of a table
        #[arg(long)]
        json: bool,
    },
    /// Save a picture of a window as PNG and print its path
    Capture {
        /// A handle from tandem run, a window id, focused, app:ID or title:TEXT
        window: Target,
        /// Where to save it (default: a new file in the temporary folder)
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
    /// Save a picture of the whole screen, or of a private workspace, as PNG and print its path
    Screen {
        /// The private workspace of the program started as HANDLE
        handle: Option<String>,
        /// Where to save it (default: a new file in the temporary folder)
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
    /// Start a program in the agent workspace and print its handle
    ///
    /// Returns once the program has started; with --wait-window, once its first window is open. The program keeps running after
    /// tandem exits, and its output goes to a log file.
    Run {
        /// Open the program on the person's screen instead of the agent workspace
        #[arg(long)]
        here: bool,
        /// Use a separate display with a separate session bus
        #[arg(long, conflicts_with = "here")]
        nested: bool,
        /// Let the program share its app instances, caches and profiles with the copies you have open. Without it, a program
        /// that is already open elsewhere starts a separate copy in the private workspace instead of handing over to yours.
        #[arg(long, requires = "nested")]
        shared: bool,
        /// Size of the private workspace in pixels, optionally with its physical size, such as 1920x1200:302x189mm for a 14"
        /// laptop panel, which runs at 150%. Kestrel picks the display's scale from the physical size, as it does for real
        /// screens.
        #[arg(long, requires = "nested", default_value = "1280x800", value_name = "WxH[:WxHmm]", value_parser = parse_size)]
        size: String,
        /// Wait until the program opens its first window
        #[arg(long)]
        wait_window: bool,
        /// How many seconds --wait-window waits
        #[arg(long, default_value_t = 30, value_name = "SECONDS")]
        timeout: u32,
        /// Where the program's output goes (default: a new file in the temporary folder)
        #[arg(long)]
        log: Option<PathBuf>,
        /// The program and its arguments
        #[arg(required = true, trailing_var_arg = true, allow_hyphen_values = true)]
        command: Vec<OsString>,
    },
    /// Close a program started with tandem run, and its private workspace
    Stop { handle: String },
    /// Let go of the desktop when your work is done, and close the programs you name
    ///
    /// Ends the glow, the pointer and the privacy indicator and returns windows you were handed. You keep your permission, so
    /// the next command carries on without asking again.
    Finish { handles: Vec<String> },
    /// Click at a point of a window
    Click {
        #[command(flatten)]
        at: At,
        #[arg(long, value_enum, default_value_t = Button::Left)]
        button: Button,
        /// Click twice
        #[arg(long)]
        double: bool,
    },
    /// Move the pointer to a point of a window
    Move {
        #[command(flatten)]
        at: At,
    },
    /// Press at one point of a window, move to another and release there
    Drag {
        #[command(flatten)]
        at: At,
        /// Where to release, from the left edge
        to_x: f64,
        /// Where to release, from the top edge
        to_y: f64,
        #[arg(long, value_enum, default_value_t = Button::Left)]
        button: Button,
        /// Hold modifiers such as ctrl or shift+alt during the drag
        #[arg(long, default_value = "")]
        modifiers: String,
    },
    /// Scroll at a point of a window
    Scroll {
        #[command(flatten)]
        at: At,
        /// Steps down, or up when negative
        #[arg(long, default_value_t = 3, allow_negative_numbers = true)]
        dy: i32,
        /// Steps right, or left when negative
        #[arg(long, default_value_t = 0, allow_negative_numbers = true)]
        dx: i32,
    },
    /// Type text into a window
    Type {
        /// A handle from tandem run, a window id, focused, app:ID or title:TEXT
        window: Target,
        /// The text; a newline presses enter
        text: String,
    },
    /// Press a key or a combination in a window, such as enter, ctrl+s or ctrl+shift+t
    ///
    /// Modifiers stay held while the keys after them are pressed in turn, so alt+tab+tab presses tab twice with alt held, and
    /// a combination of modifiers alone, such as super or super+alt, presses just them.
    Key {
        /// A handle from tandem run, a window id, focused, app:ID or title:TEXT
        window: Target,
        /// Keys joined by +, such as enter, ctrl+s, alt+tab+tab or super+alt
        combo: String,
        /// Seconds to keep the modifiers held before releasing them, or the key when there are none, such as for a long press
        #[arg(long, default_value = "0", value_name = "SECONDS", value_parser = parse_hold)]
        hold: Hold,
    },
}

#[derive(clap::Args)]
pub struct At {
    /// A handle from tandem run, a window id, focused, app:ID or title:TEXT
    pub window: Target,
    /// Pixels from the left edge of the window's picture
    pub x: f64,
    /// Pixels from the top edge of the window's picture
    pub y: f64,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Button {
    Left,
    Middle,
    Right,
}

impl Button {
    pub fn number(self) -> u32 {
        match self {
            Self::Left => 1,
            Self::Middle => 2,
            Self::Right => 3,
        }
    }
}

#[derive(Clone, Copy)]
pub struct Hold(u32);

impl Hold {
    pub fn as_millis(self) -> u32 {
        self.0
    }
}

fn parse_hold(text: &str) -> Result<Hold, String> {
    text.parse::<f64>()
        .ok()
        .filter(|seconds| (0.0..=60.0).contains(seconds))
        .map(|seconds| Hold((seconds * 1000.0).round() as u32))
        .ok_or_else(|| "use seconds from 0 to 60, such as 2 or 0.5".into())
}

fn dimensions(text: &str) -> Option<(u16, u16)> {
    let (width, height) = text.split_once('x')?;
    Some((width.parse().ok()?, height.parse().ok()?))
}

pub(crate) fn parse_size(text: &str) -> Result<String, String> {
    let (pixels, physical) = match text.split_once(':') {
        Some((pixels, physical)) => (pixels, Some(physical)),
        None => (text, None),
    };
    let pixels_fit =
        dimensions(pixels).is_some_and(|(width, height)| width >= 320 && height >= 240);
    let physical_fits = physical.is_none_or(|physical| {
        physical
            .strip_suffix("mm")
            .and_then(dimensions)
            .is_some_and(|(width, height)| width > 0 && height > 0)
    });
    if pixels_fit && physical_fits {
        Ok(text.into())
    } else {
        Err("use WIDTHxHEIGHT, at least 320x240, optionally followed by :WIDTHxHEIGHTmm, such as 1920x1200:302x189mm".into())
    }
}
