use std::cell::RefCell;

use adler::{App, Launch, State, command};
use magpie_lib::folder::kinds::{Kind, kind};
use magpie_lib::photo;

use crate::playback::facts;

/// The title bar, and the space around a picture.
const AROUND: [f32; 2] = [16.0, 56.0];
const LARGEST: [f32; 2] = [1180.0, 780.0];
const SMALLEST: [f32; 2] = [520.0, 380.0];

/// How large the window opens for a photo or a film, so that it has the same shape.
pub fn shape(launch: &Launch) -> Option<(u32, u32)> {
    let file = launch.files.first()?;
    let (width, height) = match kind(file)? {
        Kind::Image => photo::facts(file).size?,
        Kind::Video => facts(file)?.size?,
        _ => return None,
    };
    let natural = [width as f32, height as f32];
    let scale = (LARGEST[0] / natural[0])
        .min(LARGEST[1] / natural[1])
        .min(1.0);
    let side = |axis: usize| (natural[axis] * scale).max(SMALLEST[axis]) + AROUND[axis];
    Some((side(0).round() as u32, side(1).round() as u32))
}

/// Keeps the screen on while something is watched.
#[derive(Default)]
pub struct Awake(RefCell<Option<adler::SleepBlocker>>);

/// Keeps the screen on for a reason people can read, until there is none. A film plays just as well
/// on a desktop that can't.
#[command]
pub async fn keep_awake(app: App, awake: State<Awake>, reason: Option<String>) {
    let blocker = match reason {
        Some(reason) => app
            .keep_screen_on(&reason)
            .await
            .inspect_err(|error| eprintln!("the screen may go dark: {error}"))
            .ok(),
        None => None,
    };
    *awake.0.borrow_mut() = blocker;
}
