use adler::Launch;
use magpie_lib::folder::kinds::{Kind, kind};
use magpie_lib::photo;

/// The title bar, and the space around a picture.
const AROUND: [f32; 2] = [16.0, 56.0];
const LARGEST: [f32; 2] = [1180.0, 780.0];
const SMALLEST: [f32; 2] = [520.0, 380.0];

/// How large the window opens for a photo, so that it has the photo's shape.
pub fn shape(launch: &Launch) -> Option<(u32, u32)> {
    let file = launch.files.first()?;
    if kind(file) != Some(Kind::Image) {
        return None;
    }
    let (width, height) = photo::facts(file).size?;
    let natural = [width as f32, height as f32];
    let scale = (LARGEST[0] / natural[0])
        .min(LARGEST[1] / natural[1])
        .min(1.0);
    let side = |axis: usize| (natural[axis] * scale).max(SMALLEST[axis]) + AROUND[axis];
    Some((side(0).round() as u32, side(1).round() as u32))
}
