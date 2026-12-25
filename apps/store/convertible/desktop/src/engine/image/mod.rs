pub mod colour;
pub mod decode;
pub mod edit;
pub mod encode;
mod fit;
pub mod gif;
pub mod jpeg;
pub mod marks;
pub mod proxy;

use std::fs::{self, File};
use std::io::BufWriter;
use std::path::Path;

use image::metadata::Orientation;
use image::{DynamicImage, RgbaImage};

use self::decode::{Decoded, Metadata};
use self::encode::Settings;
use super::Progress;
use super::error::Result;
use super::formats::Format;
use super::job::{Edits, Job, Options};

fn with_metadata(decoded: Decoded, job: &Job) -> Decoded {
    let Decoded { image, metadata } = decoded;
    let keep = job.options.keep_metadata;
    let icc = metadata.icc.as_deref().filter(|profile| {
        keep && encode::holds_profile(&job.format) && colour::describes(profile, &image)
    });
    let (image, icc) = if icc.is_some() {
        (image, metadata.icc)
    } else {
        (colour::to_srgb(image, metadata.icc.as_deref()), None)
    };
    let exif = metadata
        .exif
        .filter(|_| keep && !job.edits.hides_content())
        .map(|mut exif| {
            let _ = Orientation::remove_from_exif_chunk(&mut exif);
            exif
        });
    Decoded {
        image,
        metadata: Metadata { icc, exif },
    }
}

fn encoded(image: &DynamicImage, profile: Option<&[u8]>, job: &Job) -> Result<Vec<u8>> {
    let settings = Settings {
        quality: job.options.quality,
        lossless: job.options.lossless,
        profile,
    };
    match job.options.target_bytes {
        Some(target) => fit::to_size(image, &job.format, &settings, target),
        None => encode::encode(image, &job.format, &settings),
    }
}

pub fn convert(job: &Job, source: &Format, progress: &Progress) -> Result<()> {
    if source.id == "gif" && job.format == "gif" {
        return animated(job, progress);
    }
    let decoded = decode::decode(&job.inputs[0], source)?;
    let Decoded { image, metadata } = with_metadata(decoded, job);
    progress.report(0.4);
    let image = edit::apply(image, &job.edits, &job.options)?;
    progress.report(0.6);
    let bytes = encoded(&image, metadata.icc.as_deref(), job)?;
    progress.report(0.9);
    let bytes = encode::embed(bytes, &job.format, &metadata);
    fs::write(&job.temp, bytes)?;
    Ok(())
}

fn frame_buffer(frame: RgbaImage, edits: &Edits, options: &Options) -> Result<RgbaImage> {
    Ok(edit::apply(DynamicImage::ImageRgba8(frame), edits, options)?.into_rgba8())
}

fn animated(job: &Job, progress: &Progress) -> Result<()> {
    let total = decode::gif_frames(&job.inputs[0])?
        .map_while(std::result::Result::ok)
        .count()
        .max(1);
    let mut writer = None;
    for (index, frame) in decode::gif_frames(&job.inputs[0])?.enumerate() {
        let frame = frame.map_err(super::error::Failure::damaged)?;
        let (numerator, denominator) = frame.delay().numer_denom_ms();
        let delay = f64::from(numerator) / f64::from(denominator.max(1));
        let pixels = frame_buffer(frame.into_buffer(), &job.edits, &job.options)?;
        let (width, height) = (pixels.width() as u16, pixels.height() as u16);
        let writer = match &mut writer {
            Some(writer) => writer,
            empty => empty.insert(gif::Writer::new(
                BufWriter::new(File::create(&job.temp)?),
                width,
                height,
            )?),
        };
        writer.push(&pixels, width, height, delay)?;
        progress.report((index + 1) as f32 / total as f32);
    }
    Ok(())
}

pub fn memory_estimate(path: &Path, format: &Format) -> u64 {
    const BYTES_PER_PIXEL: u64 = 8;
    decode::dimensions(path).map_or(1 << 28, |(width, height)| {
        let frames = if format.id == "gif" { 2 } else { 1 };
        u64::from(width) * u64::from(height) * BYTES_PER_PIXEL * frames
    })
}
