use std::collections::HashMap;
use std::fs::File;
use std::ops::RangeInclusive;
use std::os::fd::AsFd;
use std::sync::{Arc, Mutex};
use zbus::{Fd, OwnedVariant, Variant};

use super::{Response, request};

const INTERFACE: &str = "org.freedesktop.portal.Print";
type Options = HashMap<String, OwnedVariant>;
static LAST: Mutex<Option<Arc<(Options, Options)>>> = Mutex::new(None);

pub struct Layout {
    pub token: u32,
    pub width_mm: f64,
    pub height_mm: f64,
    pub margins_mm: [f64; 4],
    pub pages: Vec<RangeInclusive<u32>>,
}

fn text<'a>(options: &'a Options, key: &str) -> Option<&'a str> {
    options.get(key).and_then(|value| value.try_into().ok())
}

fn ranges(settings: &Options) -> Result<Vec<RangeInclusive<u32>>, String> {
    if text(settings, "print-pages") != Some("ranges") {
        return Ok(Vec::new());
    }
    let invalid = || "Invalid print page range".to_owned();
    text(settings, "page-ranges")
        .ok_or_else(invalid)?
        .split(',')
        .map(|part| {
            let (start, end) = part.split_once('-').unwrap_or((part, part));
            let start = start.trim().parse().map_err(|_| invalid())?;
            let end = end.trim().parse().map_err(|_| invalid())?;
            (start <= end).then_some(start..=end).ok_or_else(invalid)
        })
        .collect()
}

pub async fn prepare(parent: &str, title: &str) -> Result<Option<Layout>, String> {
    let previous = LAST.lock().unwrap().clone().unwrap_or_default();
    let (response, mut results) = request(INTERFACE, "PreparePrint", |token| {
        let options = HashMap::from([
            ("handle_token", Variant::from(token)),
            ("modal", Variant::from(true)),
        ]);
        (parent, title, &previous.0, &previous.1, options)
    })
    .await?;
    match response {
        Response::Cancelled => return Ok(None),
        Response::Ended => return Err("Print dialog closed".to_owned()),
        Response::Answered => (),
    }
    let token = results
        .get("token")
        .and_then(|v| u32::try_from(v).ok())
        .ok_or("Missing print token")?;
    let mut dictionary = |key| {
        results
            .remove(key)
            .and_then(|v| Options::try_from(v).ok())
            .unwrap_or_default()
    };
    let mut settings = dictionary("settings");
    let setup = dictionary("page-setup");
    let mm = |field: &str, default| {
        setup
            .get(field)
            .and_then(|v| f64::try_from(v).ok())
            .unwrap_or(default)
    };
    let mut width_mm = mm("Width", 210.);
    let mut height_mm = mm("Height", 297.);
    if text(&setup, "Orientation")
        .or_else(|| text(&settings, "orientation"))
        .is_some_and(|o| o.ends_with("landscape"))
    {
        std::mem::swap(&mut width_mm, &mut height_mm);
    }
    let margins_mm =
        ["MarginTop", "MarginRight", "MarginBottom", "MarginLeft"].map(|field| mm(field, 12.));
    let pages = ranges(&settings)?;
    for key in ["print-pages", "page-ranges", "n-copies"] {
        settings.remove(key);
    }
    *LAST.lock().unwrap() = Some(Arc::new((settings, setup)));
    Ok(Some(Layout {
        token,
        width_mm,
        height_mm,
        margins_mm,
        pages,
    }))
}

pub async fn document(
    parent: &str,
    title: &str,
    file: &File,
    prepared: Option<u32>,
) -> Result<bool, String> {
    let (response, _) = request(INTERFACE, "Print", |handle| {
        let mut options = HashMap::from([
            ("handle_token", Variant::from(handle)),
            ("modal", Variant::from(true)),
        ]);
        if let Some(token) = prepared {
            options.insert("token", Variant::from(token));
        }
        (parent, title, Fd::from(file.as_fd()), options)
    })
    .await?;
    match response {
        Response::Answered => Ok(true),
        Response::Cancelled => Ok(false),
        Response::Ended => Err("Print job rejected".to_owned()),
    }
}
