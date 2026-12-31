pub mod custom;
pub use roof::{Sound as Sample, play, preview};
mod meter;
pub use meter::Meters;
mod roof;

use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Output,
    Input,
}
