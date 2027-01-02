use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::path::PathBuf;

use adler::{App, Channel, State, command};
use magpie_lib::folder::Item;
use magpie_lib::library;
use magpie_lib::video::{self, SubtitleFile};
use serde::Deserialize;

use super::{millis, uri};
use crate::playback::{Stills, facts};

/// How many films are looked at before their lengths are told.
const BATCH: usize = 8;

/// The pictures of films that are shown along a strip, by the names the interface gave them.
#[derive(Default)]
pub struct Strips(RefCell<HashMap<String, Strip>>, Cell<u64>);

#[derive(Clone, PartialEq)]
struct Strip {
    path: PathBuf,
    count: u32,
    drawn: u32,
    /// Tells who draws it now, who is the last one that asked.
    turn: u64,
}

/// Which moments of a film a strip shows.
#[derive(Deserialize, specta::Type)]
pub struct Moments {
    path: PathBuf,
    /// How long the film is, in seconds.
    length: f64,
    count: u32,
    height: u32,
}

/// The film whose moments are looked at ahead.
#[derive(Default)]
pub struct Ahead(RefCell<Option<(PathBuf, Stills)>>);

/// Draws moments of a film from its start to its end in the images `frame:<name>/<number>`, and says
/// how many there are so far. What a name showed before is kept when it's the same.
#[command]
pub async fn draw_strip(
    app: App,
    strips: State<Strips>,
    name: String,
    moments: Moments,
    drawn: Channel<u32>,
) -> adler::Result {
    let Moments {
        path,
        length,
        count,
        height,
    } = moments;
    let same = |strip: &Strip| strip.path == path && strip.count == count;
    let before = strips.0.borrow().get(&name).cloned();
    let from = match &before {
        Some(strip) if same(strip) => strip.drawn,
        _ => 0,
    };
    for left in from..before.map_or(0, |strip| strip.drawn) {
        app.frame(format!("{name}/{left}"), None);
    }
    let turn = strips.1.get() + 1;
    strips.1.set(turn);
    let strip = Strip {
        path: path.clone(),
        count,
        drawn: from,
        turn,
    };
    strips.0.borrow_mut().insert(name.clone(), strip);
    drawn.send(from);
    if from == count {
        return Ok(());
    }
    let stills = Stills::open(&uri(&path)?)?;
    for index in from..count {
        let at = length * (f64::from(index) + 0.5) / f64::from(count);
        let still = stills.at(millis(at), height).await;
        let mut strips = strips.0.borrow_mut();
        let Some(strip) = strips.get_mut(&name).filter(|strip| strip.turn == turn) else {
            return Ok(());
        };
        strip.drawn += 1;
        app.frame(format!("{name}/{index}"), still);
        drawn.send(index + 1);
    }
    Ok(())
}

/// Draws a moment of a film in the image `frame:ahead`, unless another one is asked for meanwhile.
#[command]
pub async fn look_ahead(
    app: App,
    ahead: State<Ahead>,
    path: PathBuf,
    at: f64,
    height: u32,
) -> adler::Result<bool> {
    let known = ahead
        .0
        .borrow()
        .as_ref()
        .filter(|(film, _)| *film == path)
        .map(|(_, stills)| stills.clone());
    let stills = match known {
        Some(stills) => stills,
        None => {
            let stills = Stills::open(&uri(&path)?)?;
            ahead.0.replace(Some((path, stills.clone())));
            stills
        }
    };
    let still = stills.at(millis(at), height).await;
    let seen = still.is_some();
    if seen {
        app.frame("ahead", still);
    }
    Ok(seen)
}

/// Forgets the film of [`look_ahead`].
#[command]
pub fn stop_looking_ahead(app: App, ahead: State<Ahead>) {
    ahead.0.take();
    app.frame("ahead", None);
}

/// How long films are, in seconds, told as soon as it is known.
#[command]
pub async fn film_lengths(films: Vec<Item>, found: Channel<Vec<(String, f64)>>) {
    adler::blocking(move || {
        library::lengths(
            films,
            BATCH,
            |path| facts(path)?.length,
            |lengths| {
                found.send(lengths);
            },
        );
    })
    .await;
}

/// Subtitles in files beside a video.
#[command]
pub async fn subtitle_files(path: PathBuf) -> Vec<SubtitleFile> {
    adler::blocking(move || video::subtitle_files(&path)).await
}
