use gio::prelude::*;
use serde::Serialize;

use super::choices::{COLOR, Choices, MONOCHROME, parse_ranges};
use crate::portal::{Results, option};

const DUPLEX: [(&str, &str); 3] = [
    ("simplex", "one-sided"),
    ("vertical", "two-sided-long-edge"),
    ("horizontal", "two-sided-short-edge"),
];
const ONE_SIDED: &str = "one-sided";
const MARGIN_SIDES: [&str; 4] = ["MarginTop", "MarginBottom", "MarginLeft", "MarginRight"];
const PAGE_CHOICES: [&str; 4] = ["all", "current", "selection", "ranges"];
const REPLACED_SETTINGS: [&str; 2] = ["output-uri", "page-ranges"];

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    #[serde(skip_serializing_if = "Option::is_none")]
    printer: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    copies: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    collate: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pages: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    ranges: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    size: Option<(f64, f64)>,
    #[serde(skip_serializing_if = "Option::is_none")]
    orientation: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    sides: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    color_mode: Option<&'static str>,
}

fn display_ranges(gtk: &str) -> String {
    gtk.split(',')
        .map(|range| {
            range
                .split('-')
                .map(|page| {
                    page.trim()
                        .parse::<u32>()
                        .map_or_else(|_| page.to_owned(), |page| (page + 1).to_string())
                })
                .collect::<Vec<_>>()
                .join("-")
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn gtk_ranges(ranges: &[(i32, i32)]) -> String {
    ranges
        .iter()
        .map(|&(start, end)| {
            if start == end {
                format!("{}", start - 1)
            } else {
                format!("{}-{}", start - 1, end - 1)
            }
        })
        .collect::<Vec<_>>()
        .join(",")
}

fn is_true(text: &str) -> bool {
    text.eq_ignore_ascii_case("true")
}

pub fn preferences(settings: &Results, page_setup: &Results) -> Preferences {
    let setting = |key: &str| option::<String>(settings, key);
    let orientation =
        option::<String>(page_setup, "Orientation").or_else(|| setting("orientation"));
    let landscape = orientation.is_some_and(|orientation| orientation.ends_with("landscape"));
    Preferences {
        printer: setting("printer"),
        copies: setting("n-copies")
            .and_then(|copies| copies.parse().ok())
            .filter(|&copies| copies > 0),
        collate: setting("collate").map(|collate| is_true(&collate)),
        pages: setting("print-pages").filter(|pages| PAGE_CHOICES.contains(&pages.as_str())),
        ranges: setting("page-ranges")
            .filter(|ranges| !ranges.is_empty())
            .map(|ranges| display_ranges(&ranges)),
        size: option::<f64>(page_setup, "Width").zip(option::<f64>(page_setup, "Height")),
        orientation: Some(if landscape { "landscape" } else { "portrait" }),
        sides: setting("duplex").and_then(|duplex| {
            DUPLEX
                .into_iter()
                .find(|(gtk, _)| *gtk == duplex)
                .map(|(_, sides)| sides)
        }),
        color_mode: setting("use-color")
            .map(|color| if is_true(&color) { COLOR } else { MONOCHROME }),
    }
}

pub fn settings(choices: &Choices, settings: &Results) -> Results {
    let mut updated: Results = settings
        .iter()
        .filter(|(key, _)| !REPLACED_SETTINGS.contains(&key.as_str()))
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    let mut set = |key: &str, value: String| {
        updated.insert(key.into(), value.to_variant());
    };
    set("printer", choices.printer.clone());
    set("n-copies", choices.copies.to_string());
    set("collate", choices.collate.to_string());
    set("print-pages", choices.pages.clone());
    set("orientation", choices.orientation.clone());
    set("output-file-format", "pdf".into());
    if choices.pages == "ranges"
        && let Some(ranges) = parse_ranges(&choices.ranges)
    {
        set("page-ranges", gtk_ranges(&ranges));
    }
    if let Some((duplex, _)) = DUPLEX
        .into_iter()
        .find(|(_, sides)| *sides == choices.sides || choices.by_hand() && *sides == ONE_SIDED)
    {
        set("duplex", duplex.into());
    }
    if !choices.color_mode.is_empty() {
        set("use-color", (choices.color_mode == COLOR).to_string());
    }
    if let Some(paper) = &choices.paper {
        set("paper-format", paper.keyword.clone());
        set("paper-width", paper.width.to_string());
        set("paper-height", paper.height.to_string());
    }
    updated
}

pub fn page_setup(choices: &Choices, page_setup: &Results) -> Results {
    let mut updated = page_setup.clone();
    updated.insert("Orientation".into(), choices.orientation.to_variant());
    if let Some(paper) = &choices.paper {
        updated.remove("PPDName");
        updated.insert("Name".into(), paper.keyword.to_variant());
        updated.insert("DisplayName".into(), paper.name.to_variant());
        updated.insert("Width".into(), paper.width.to_variant());
        updated.insert("Height".into(), paper.height.to_variant());
    }
    if let Some(margin) = choices.margin() {
        for side in MARGIN_SIDES {
            updated.insert(side.into(), margin.to_variant());
        }
    }
    updated
}
