use serde::{Deserialize, Serialize};

use crate::error::Error;

const CLOCKS: [&str; 6] = ["monument", "centered", "stacked", "serif", "heavy", "thin"];
const DATES: [&str; 2] = ["above", "below"];
const MATERIALS: [&str; 7] = [
    "frosted", "fluted", "luca", "maris", "niko", "rina", "clear",
];
const PLACES: [&str; 7] = [
    "top-start",
    "top-center",
    "top-end",
    "middle-start",
    "middle-center",
    "bottom-start",
    "bottom-center",
];

pub type LockParts = (String, String, String, String, String, String);

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockLook {
    clock: String,
    clock_color: String,
    date: String,
    material: String,
    clock_place: String,
    sign_in_place: String,
}

fn one_of(kind: &str, name: String, names: &[&str]) -> Result<String, Error> {
    if names.contains(&name.as_str()) {
        Ok(name)
    } else {
        Err(Error::InvalidArgs(format!(
            "There's no {kind} called {name}"
        )))
    }
}

fn color(color: String) -> Result<String, Error> {
    let hex = color.strip_prefix('#').unwrap_or_default();
    if color.is_empty() || (hex.len() == 6 && hex.chars().all(|digit| digit.is_ascii_hexdigit())) {
        Ok(color)
    } else {
        Err(Error::invalid(
            "The clock color must be empty or written as #rrggbb",
        ))
    }
}

impl LockLook {
    pub fn new(
        (clock, clock_color, date, material, clock_place, sign_in_place): LockParts,
    ) -> Result<Self, Error> {
        Ok(Self {
            clock: one_of("clock", clock, &CLOCKS)?,
            clock_color: color(clock_color)?,
            date: one_of("date position", date, &DATES)?,
            material: one_of("lock screen glass", material, &MATERIALS)?,
            clock_place: one_of("place", clock_place, &PLACES)?,
            sign_in_place: one_of("place", sign_in_place, &PLACES)?,
        })
    }

    pub fn parts(&self) -> LockParts {
        (
            self.clock.clone(),
            self.clock_color.clone(),
            self.date.clone(),
            self.material.clone(),
            self.clock_place.clone(),
            self.sign_in_place.clone(),
        )
    }
}

impl Default for LockLook {
    fn default() -> Self {
        Self {
            clock: CLOCKS[0].into(),
            clock_color: String::new(),
            date: DATES[0].into(),
            material: MATERIALS[0].into(),
            clock_place: "bottom-start".into(),
            sign_in_place: "middle-center".into(),
        }
    }
}
