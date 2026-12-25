use std::fs;
use std::path::Path;

use psd::{Psd, PsdLayer};
use rayon::prelude::*;
use serde::Serialize;
use specta::Type;

use super::premultiply;
use crate::files::{cache_file, failed};

/// The part of a layer on the canvas that holds pixels.
#[derive(Serialize, Type)]
pub struct ImportedPixels {
    file: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

#[derive(Serialize, Type)]
pub struct ImportedLayer {
    pixels: Option<ImportedPixels>,
    name: String,
    opacity: f64,
    visible: bool,
    blend: &'static str,
}

#[derive(Serialize, Type)]
pub struct Layered {
    width: u32,
    height: u32,
    layers: Vec<ImportedLayer>,
}

fn blend(mode: impl std::fmt::Debug) -> &'static str {
    match format!("{mode:?}").as_str() {
        "Multiply" => "multiply",
        "Screen" => "screen",
        "Overlay" => "overlay",
        "Darken" => "darken",
        "Lighten" => "lighten",
        "ColorDodge" => "color-dodge",
        "ColorBurn" => "color-burn",
        "HardLight" => "hard-light",
        "SoftLight" => "soft-light",
        "Difference" => "difference",
        "LinearDodge" => "add",
        _ => "normal",
    }
}

fn shown(psd: &Psd, hidden_bit: bool, mut group: Option<u32>) -> bool {
    if hidden_bit {
        return false;
    }
    while let Some(id) = group {
        let Some(parent) = psd.groups().get(&id) else {
            return true;
        };
        if parent.visible() {
            return false;
        }
        group = parent.parent_id();
    }
    true
}

impl ImportedPixels {
    fn write(mut rgba: Vec<u8>, x: u32, y: u32, width: u32, height: u32) -> Result<Self, String> {
        premultiply(&mut rgba);
        let target = cache_file("layer")?;
        fs::write(&target, rgba).map_err(failed)?;
        Ok(Self {
            file: target.to_string_lossy().into_owned(),
            x,
            y,
            width,
            height,
        })
    }
}

/// Where the part of a layer from `first` to `last` meets a canvas of `size`
/// pixels.
fn span(first: i32, last: i32, size: u32) -> Option<(u32, u32)> {
    let from = first.max(0) as u32;
    let to = (i64::from(last) + 1).clamp(0, i64::from(size)) as u32;
    (from < to).then_some((from, to - from))
}

fn pixels(psd: &Psd, layer: &PsdLayer) -> Result<Option<ImportedPixels>, String> {
    let across = span(layer.layer_left(), layer.layer_right(), psd.width());
    let down = span(layer.layer_top(), layer.layer_bottom(), psd.height());
    let (Some((x, width)), Some((y, height))) = (across, down) else {
        return Ok(None);
    };
    let canvas = layer.rgba();
    let row = psd.width() as usize * 4;
    let mut rgba = Vec::with_capacity(width as usize * height as usize * 4);
    for line in canvas
        .chunks_exact(row)
        .skip(y as usize)
        .take(height as usize)
    {
        rgba.extend_from_slice(&line[x as usize * 4..(x + width) as usize * 4]);
    }
    ImportedPixels::write(rgba, x, y, width, height).map(Some)
}

pub fn open_psd(path: &Path) -> Result<Layered, String> {
    let psd = Psd::from_bytes(&fs::read(path).map_err(failed)?).map_err(failed)?;
    let layers = if psd.layers().is_empty() {
        vec![ImportedLayer {
            pixels: Some(ImportedPixels::write(
                psd.rgba(),
                0,
                0,
                psd.width(),
                psd.height(),
            )?),
            name: String::new(),
            opacity: 1.0,
            visible: true,
            blend: "normal",
        }]
    } else {
        psd.layers()
            .par_iter()
            .rev()
            .map(|layer| {
                Ok(ImportedLayer {
                    pixels: pixels(&psd, layer)?,
                    name: layer.name().to_string(),
                    opacity: f64::from(layer.opacity()) / 255.0,
                    visible: shown(&psd, layer.visible(), layer.parent_id()),
                    blend: blend(layer.blend_mode()),
                })
            })
            .collect::<Result<_, String>>()?
    };
    Ok(Layered {
        width: psd.width(),
        height: psd.height(),
        layers,
    })
}
