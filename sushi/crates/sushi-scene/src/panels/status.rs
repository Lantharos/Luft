use tiny_skia::{FillRule, PixmapMut, Rect as SkRect, Transform};

use crate::{Layout, Rect, text, white};

const TITLE_SIZE: f32 = 17.0;
const NOTE_SIZE: f32 = 13.0;
const BAR_WIDTH: f32 = 240.0;
const BAR_HEIGHT: f32 = 4.0;
const SWEEP_SECONDS: f32 = 1.6;
const SWEEP_SHARE: f32 = 0.3;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Status {
    pub title: &'static str,
    pub note: &'static str,
    pub seconds: f32,
}

struct Lines {
    title: f32,
    bar: f32,
    note: f32,
}

fn lines(layout: &Layout) -> Lines {
    let scale = layout.scale;
    let title = layout.loader_center.1 - 30.0 * scale;
    Lines {
        title,
        bar: title + 22.0 * scale,
        note: title + 52.0 * scale,
    }
}

pub fn bounds(layout: &Layout) -> Rect {
    let lines = lines(layout);
    let top = lines.title - TITLE_SIZE * layout.scale * 1.4;
    let bottom = lines.note + NOTE_SIZE * layout.scale * 0.6;
    Rect {
        x: 0,
        y: top as i32,
        width: layout.width,
        height: libm::ceilf(bottom - top) as u32,
    }
}

fn fill_pill(pixmap: &mut PixmapMut, area: Option<SkRect>, alpha: f32, view: Transform) {
    let Some(shape) = area.and_then(crate::pill) else {
        return;
    };
    pixmap.fill_path(&shape, &white(alpha), FillRule::Winding, view, None);
}

fn swept_span(seconds: f32, width: f32, height: f32) -> Option<(f32, f32)> {
    let sweep = width * SWEEP_SHARE;
    let cycles = seconds / SWEEP_SECONDS;
    let travel = crate::ease(cycles - libm::floorf(cycles));
    let start = (width + sweep) * travel - sweep;
    let (from, to) = (start.max(0.0), (start + sweep).min(width));
    (to - from >= height).then_some((from, to - from))
}

fn draw_bar(pixmap: &mut PixmapMut, layout: &Layout, view: Transform, seconds: f32, alpha: f32) {
    let scale = layout.scale;
    let (width, height) = (BAR_WIDTH * scale, BAR_HEIGHT * scale);
    let left = layout.loader_center.0 - width / 2.0;
    let top = lines(layout).bar - height / 2.0;
    fill_pill(
        pixmap,
        SkRect::from_xywh(left, top, width, height),
        0.18 * alpha,
        view,
    );
    if let Some((offset, length)) = swept_span(seconds, width, height) {
        fill_pill(
            pixmap,
            SkRect::from_xywh(left + offset, top, length, height),
            0.92 * alpha,
            view,
        );
    }
}

pub fn draw(pixmap: &mut PixmapMut, layout: &Layout, view: Transform, status: &Status, alpha: f32) {
    let scale = layout.scale;
    let lines = lines(layout);
    let at = |baseline: f32| (layout.loader_center.0, baseline);
    text::centered(
        pixmap,
        view,
        status.title,
        at(lines.title),
        TITLE_SIZE * scale,
        0.92 * alpha,
    );
    draw_bar(pixmap, layout, view, status.seconds, alpha);
    text::centered(
        pixmap,
        view,
        status.note,
        at(lines.note),
        NOTE_SIZE * scale,
        0.6 * alpha,
    );
}
