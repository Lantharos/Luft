mod links;
mod text;
mod worker;

use std::path::Path;
use std::sync::Arc;

use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::Pdf;
use hayro::kurbo::Affine;
use hayro::vello_cpu::color::palette::css::WHITE;
use hayro::vello_cpu::{Pixmap, RasterizerSettings, RenderContext, Resources, TargetInit};
use hayro::{RenderSettings, render_into};
use luft_i18n::t;

pub use links::{Link, Target};
pub use text::{Line, Match};

use crate::l10n::L10N;
use crate::photo::Pixels;
use worker::Worker;

/// The part of a page that is drawn, in pixels.
#[derive(Clone, Copy)]
pub struct Region {
    pub x: f64,
    pub y: f64,
    pub width: u16,
    pub height: u16,
}

/// A PDF that is open. Drawing it never waits for reading its text.
pub struct Document {
    pdf: Arc<Pdf>,
    drawing: Worker,
    reading: Worker,
}

impl Document {
    pub fn open(path: &Path) -> Result<Self, String> {
        let data = std::fs::read(path).map_err(|error| error.to_string())?;
        let pdf = Pdf::new(data)
            .ok()
            .filter(|pdf| !pdf.pages().is_empty())
            .ok_or_else(|| t!(L10N, "magpie-document-damaged"))?;
        let pdf = Arc::new(pdf);
        Ok(Self {
            drawing: Worker::new(pdf.clone()),
            reading: Worker::new(pdf.clone()),
            pdf,
        })
    }

    /// How wide and tall each page is.
    pub fn pages(&self) -> Vec<(f32, f32)> {
        self.pdf
            .pages()
            .iter()
            .map(|page| page.render_dimensions())
            .collect()
    }

    /// Draws a part of a page at a scale. Nothing when nobody waits for it by the time it is its turn.
    pub async fn draw(&self, page: usize, scale: f64, region: Region) -> Option<Pixels> {
        let work = self.drawing.run(move |pdf, kept| {
            let page = pdf.pages().get(page)?;
            let mut context = RenderContext::new(region.width, region.height);
            let transform = Affine::translate((-region.x, -region.y))
                * Affine::scale(scale)
                * text::upright(page);
            render_into(
                page,
                &kept.drawing,
                &InterpreterSettings::default(),
                &RenderSettings::default(),
                &mut context,
                transform,
            );
            context.flush();
            let mut pixmap = Pixmap::new(region.width, region.height);
            context.render_with(
                &mut pixmap,
                &mut Resources::default(),
                RasterizerSettings {
                    target_init: TargetInit::Clear(WHITE),
                    ..RasterizerSettings::default()
                },
            );
            Some(Pixels {
                width: region.width.into(),
                height: region.height.into(),
                rgba: pixmap.data_as_u8_slice().to_vec(),
            })
        });
        work.await.flatten()
    }

    /// The text of a page, line by line as it was written.
    pub async fn text(&self, page: usize) -> Vec<Line> {
        let work = self.reading.run(move |pdf, kept| {
            let page = pdf.pages().get(page)?;
            Some(text::read(page, &kept.reading))
        });
        work.await.flatten().unwrap_or_default()
    }

    /// Where a page leads to.
    pub async fn links(&self, page: usize) -> Vec<Link> {
        let work = self
            .reading
            .run(move |pdf, _| Some(links::on(pdf, pdf.pages().get(page)?)));
        work.await.flatten().unwrap_or_default()
    }

    /// Where words are on a page.
    pub async fn find(&self, page: usize, words: &str) -> Vec<Match> {
        let words = text::folded(words);
        let work = self.reading.run(move |pdf, kept| {
            let page = pdf.pages().get(page)?;
            Some(text::find(&text::read(page, &kept.reading), &words))
        });
        work.await.flatten().unwrap_or_default()
    }
}
