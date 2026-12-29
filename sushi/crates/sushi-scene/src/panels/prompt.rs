use alloc::string::String;

use tiny_skia::{FillRule, PathBuilder, PixmapMut, Rect as SkRect, Transform};

use super::key::{self, ShownKey};
use crate::{Layout, Rect, mark, text, white};

const FIELD_WIDTH: f32 = 340.0;
const FIELD_HEIGHT: f32 = 46.0;
const KEY_FIELD_ABOVE_CENTER: f32 = 48.0;
const KEY_FIELD_WIDTH: f32 = 560.0;
const TITLE_SIZE: f32 = 17.0;
const TITLE_GAP: f32 = 20.0;
const NOTE_SIZE: f32 = 13.0;
const TYPED_SIZE: f32 = 15.0;
const DOT_RADIUS: f32 = 3.5;
const DOT_SPACING: f32 = 14.0;
const PADDING: f32 = 20.0;
const SHAKE_SECONDS: f32 = 0.42;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Prompt {
    pub title: String,
    pub placeholder: String,
    pub typed: usize,
    pub text: Option<String>,
    pub key: Option<ShownKey>,
    pub note: Option<(String, f32)>,
    pub marked: bool,
    pub shake_started: Option<f32>,
}

struct Geometry {
    field: SkRect,
    note_baseline: f32,
    scale: f32,
}

fn geometry(layout: &Layout, for_key: bool) -> Geometry {
    let scale = layout.scale;
    let (cx, cy) = layout.loader_center;
    let (width, height, top) = if for_key {
        (
            KEY_FIELD_WIDTH * scale,
            key::HEIGHT * scale,
            cy - KEY_FIELD_ABOVE_CENTER * scale,
        )
    } else {
        (
            FIELD_WIDTH * scale,
            FIELD_HEIGHT * scale,
            cy - FIELD_HEIGHT * scale / 2.0,
        )
    };
    let field =
        SkRect::from_xywh(cx - width / 2.0, top, width, height).expect("the field has a size");
    Geometry {
        note_baseline: field.bottom() + 30.0 * scale,
        field,
        scale,
    }
}

fn title_baseline(geometry: &Geometry) -> f32 {
    geometry.field.top() - TITLE_GAP * geometry.scale
}

fn mark_top(geometry: &Geometry) -> f32 {
    title_baseline(geometry) - (mark::GAP + mark::HEIGHT) * geometry.scale
}

pub fn bounds(layout: &Layout, marked: bool) -> Rect {
    let geometry = geometry(layout, true);
    let top = if marked {
        mark_top(&geometry)
    } else {
        title_baseline(&geometry) - TITLE_SIZE * geometry.scale * 1.4
    };
    let bottom = geometry.note_baseline + NOTE_SIZE * geometry.scale * 0.6;
    Rect {
        x: 0,
        y: top as i32,
        width: layout.width,
        height: libm::ceilf(bottom - top) as u32,
    }
}

fn shake_offset(prompt: &Prompt, seconds: f32, scale: f32) -> f32 {
    let Some(started) = prompt.shake_started else {
        return 0.0;
    };
    let progress = (seconds - started) / SHAKE_SECONDS;
    if !(0.0..1.0).contains(&progress) {
        return 0.0;
    }
    libm::sinf(progress * core::f32::consts::TAU * 3.0) * (1.0 - progress) * 10.0 * scale
}

pub fn is_shaking(prompt: &Prompt, seconds: f32) -> bool {
    prompt
        .shake_started
        .is_some_and(|started| seconds - started < SHAKE_SECONDS)
}

fn end_that_fits(text: &str) -> &str {
    let room = FIELD_WIDTH - 2.0 * PADDING;
    text.char_indices()
        .map(|(start, _)| &text[start..])
        .find(|end| text::width(end, TYPED_SIZE) <= room)
        .unwrap_or_default()
}

fn draw_dots(
    pixmap: &mut PixmapMut,
    geometry: &Geometry,
    shift: Transform,
    typed: usize,
    alpha: f32,
) {
    let (field, scale) = (geometry.field, geometry.scale);
    let dot_y = field.top() + field.height() / 2.0;
    let first_x = field.left() + PADDING * scale;
    let room =
        libm::floorf((field.width() - PADDING * 2.0 * scale) / (DOT_SPACING * scale)) as usize;
    let paint = white(alpha);
    let mut dots = PathBuilder::new();
    for index in 0..typed.min(room) {
        dots.push_circle(
            first_x + DOT_RADIUS * scale + index as f32 * DOT_SPACING * scale,
            dot_y,
            DOT_RADIUS * scale,
        );
    }
    if let Some(dots) = dots.finish() {
        pixmap.fill_path(&dots, &paint, FillRule::Winding, shift, None);
    }
}

pub fn draw(
    pixmap: &mut PixmapMut,
    layout: &Layout,
    view: Transform,
    prompt: &Prompt,
    seconds: f32,
    alpha: f32,
) {
    let geometry = geometry(layout, prompt.key.is_some());
    let scale = geometry.scale;
    let shift = view.pre_translate(shake_offset(prompt, seconds, scale), 0.0);
    let center = layout.loader_center.0;

    if prompt.marked {
        mark::draw(pixmap, view, (center, mark_top(&geometry)), scale, alpha);
    }
    text::centered(
        pixmap,
        view,
        &prompt.title,
        (center, title_baseline(&geometry)),
        TITLE_SIZE * scale,
        0.92 * alpha,
    );

    let field = geometry.field;
    let paint = white(0.18 * alpha);
    let corner_radius = (FIELD_HEIGHT / 2.0 * scale).min(field.height() / 2.0);
    if let Some(shape) = crate::rounded(field, corner_radius) {
        pixmap.fill_path(&shape, &paint, FillRule::Winding, shift, None);
    }

    let mut write = |words: &str, brightness: f32| {
        text::draw(
            pixmap,
            shift,
            words,
            (
                field.left() + PADDING * scale,
                field.top() + field.height() / 2.0 + NOTE_SIZE * scale * 0.36,
            ),
            TYPED_SIZE * scale,
            brightness * alpha,
        );
    };
    match (&prompt.key, &prompt.text) {
        (Some(key), _) => key::draw(pixmap, geometry.field, scale, shift, key, alpha),
        _ if prompt.typed == 0 => write(&prompt.placeholder, 0.5),
        (_, Some(text)) => write(end_that_fits(text), 0.92),
        _ => draw_dots(pixmap, &geometry, shift, prompt.typed, alpha),
    }

    if let Some((note, brightness)) = &prompt.note {
        text::centered(
            pixmap,
            view,
            note,
            (center, geometry.note_baseline),
            NOTE_SIZE * scale,
            brightness * alpha,
        );
    }
}
