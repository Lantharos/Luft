use std::fs::File;
use std::io::BufReader;
use std::path::Path;

use exif::{DateTime, Exif, In, Tag, Value};
use serde::{Deserialize, Serialize};
use specta::Type;

const SIDEWAYS: [u32; 4] = [5, 6, 7, 8];

#[derive(Serialize, Default, Type)]
#[serde(rename_all = "camelCase")]
pub struct ImageDetails {
    width: Option<u32>,
    height: Option<u32>,
    camera: Option<String>,
    lens: Option<String>,
    exposure: Option<f64>,
    aperture: Option<f64>,
    iso: Option<u32>,
    focal_length: Option<f64>,
    taken: Option<String>,
    location: Option<Coordinates>,
}

#[derive(Serialize, Type)]
pub struct Coordinates {
    latitude: f64,
    longitude: f64,
    altitude: Option<f64>,
}

/// What a picture is laid out and sorted by.
#[derive(Clone, Copy, Serialize, Deserialize)]
pub struct Facts {
    pub size: Option<(u32, u32)>,
    /// When it was taken on the clock of that place, in seconds since 1970.
    pub taken: Option<i64>,
}

pub fn facts(path: &Path) -> Facts {
    let exif = read(path);
    let taken = exif.as_ref().and_then(|exif| {
        let stamp = text(exif, Tag::DateTimeOriginal).or_else(|| text(exif, Tag::DateTime))?;
        let time = DateTime::from_ascii(stamp.as_bytes()).ok()?;
        seconds(&time)
    });
    Facts {
        size: size(path, exif.as_ref()),
        taken,
    }
}

pub fn details(path: &Path) -> ImageDetails {
    let exif = read(path);
    let size = size(path, exif.as_ref());
    ImageDetails {
        width: size.map(|(width, _)| width),
        height: size.map(|(_, height)| height),
        ..exif.as_ref().map(from_exif).unwrap_or_default()
    }
}

fn read(path: &Path) -> Option<Exif> {
    let file = File::open(path).ok()?;
    exif::Reader::new()
        .read_from_container(&mut BufReader::new(file))
        .ok()
}

/// How wide and tall it is once upright.
fn size(path: &Path, exif: Option<&Exif>) -> Option<(u32, u32)> {
    if let Some([width, height]) = luft_app::thumbnails::dimensions(path) {
        return Some((width, height));
    }
    let size = imagesize::size(path).ok()?;
    let (width, height) = (size.width as u32, size.height as u32);
    let sideways = exif
        .and_then(|exif| number(exif, Tag::Orientation))
        .is_some_and(|orientation| SIDEWAYS.contains(&(orientation as u32)));
    Some(if sideways {
        (height, width)
    } else {
        (width, height)
    })
}

fn seconds(time: &DateTime) -> Option<i64> {
    let date = gio::glib::DateTime::from_utc(
        time.year.into(),
        time.month.into(),
        time.day.into(),
        time.hour.into(),
        time.minute.into(),
        time.second.into(),
    );
    date.ok().map(|date| date.to_unix())
}

fn from_exif(exif: &Exif) -> ImageDetails {
    ImageDetails {
        camera: camera(exif),
        lens: text(exif, Tag::LensModel),
        exposure: number(exif, Tag::ExposureTime),
        aperture: number(exif, Tag::FNumber),
        iso: number(exif, Tag::PhotographicSensitivity).map(|iso| iso as u32),
        focal_length: number(exif, Tag::FocalLength),
        taken: taken(exif),
        location: location(exif),
        ..ImageDetails::default()
    }
}

fn text(exif: &Exif, tag: Tag) -> Option<String> {
    let field = exif.get_field(tag, In::PRIMARY)?;
    let Value::Ascii(parts) = &field.value else {
        return None;
    };
    let text = String::from_utf8_lossy(parts.first()?).trim().to_string();
    (!text.is_empty()).then_some(text)
}

fn numbers(exif: &Exif, tag: Tag) -> Option<Vec<f64>> {
    let field = exif.get_field(tag, In::PRIMARY)?;
    let values: Vec<f64> = match &field.value {
        Value::Rational(values) => values.iter().map(|value| value.to_f64()).collect(),
        Value::SRational(values) => values.iter().map(|value| value.to_f64()).collect(),
        Value::Short(values) => values.iter().map(|&value| value.into()).collect(),
        Value::Long(values) => values.iter().map(|&value| value.into()).collect(),
        Value::Byte(values) => values.iter().map(|&value| value.into()).collect(),
        _ => return None,
    };
    (!values.is_empty() && values.iter().all(|value| value.is_finite())).then_some(values)
}

fn number(exif: &Exif, tag: Tag) -> Option<f64> {
    numbers(exif, tag)?.first().copied()
}

fn camera(exif: &Exif) -> Option<String> {
    let model = text(exif, Tag::Model);
    match (text(exif, Tag::Make), model) {
        (Some(make), Some(model)) if model.to_lowercase().starts_with(&make.to_lowercase()) => {
            Some(model)
        }
        (Some(make), Some(model)) => Some(format!("{make} {model}")),
        (make, model) => model.or(make),
    }
}

fn taken(exif: &Exif) -> Option<String> {
    let stamp = text(exif, Tag::DateTimeOriginal).or_else(|| text(exif, Tag::DateTime))?;
    let (date, time) = stamp.split_once(' ')?;
    let offset = text(exif, Tag::OffsetTimeOriginal).unwrap_or_default();
    Some(format!("{}T{time}{offset}", date.replace(':', "-")))
}

fn coordinate(exif: &Exif, tag: Tag, reference: Tag, negative: &str) -> Option<f64> {
    let parts = numbers(exif, tag)?;
    let [degrees, minutes, seconds] = parts[..] else {
        return None;
    };
    let value = degrees + minutes / 60.0 + seconds / 3600.0;
    let flipped = text(exif, reference).is_some_and(|reference| reference == negative);
    Some(if flipped { -value } else { value })
}

fn location(exif: &Exif) -> Option<Coordinates> {
    let latitude = coordinate(exif, Tag::GPSLatitude, Tag::GPSLatitudeRef, "S")?;
    let longitude = coordinate(exif, Tag::GPSLongitude, Tag::GPSLongitudeRef, "W")?;
    let below_sea = number(exif, Tag::GPSAltitudeRef) == Some(1.0);
    let altitude =
        number(exif, Tag::GPSAltitude).map(|altitude| if below_sea { -altitude } else { altitude });
    Some(Coordinates {
        latitude,
        longitude,
        altitude,
    })
}
