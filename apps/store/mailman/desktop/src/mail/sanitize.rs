use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::OnceLock;

use ammonia::{Builder, UrlRelative};
use lol_html::{RewriteStrSettings, element, rewrite_str, text};
use url::Url;

use super::plain::{escape, unescape};

pub const FILE: &str = "data-mm-file";
pub const REMOTE: &str = "data-mm-remote";
const EXTRA_TAGS: [&str; 4] = ["style", "font", "center", "big"];
const EXTRA_ATTRIBUTES: [&str; 17] = [
    "style",
    "class",
    "id",
    "align",
    "valign",
    "width",
    "height",
    "bgcolor",
    "color",
    "dir",
    "lang",
    "border",
    "cellpadding",
    "cellspacing",
    "face",
    "size",
    "role",
];
const SCHEMES: [&str; 5] = ["http", "https", "mailto", "tel", "cid"];
const TRACKERS: [&str; 22] = [
    "/track/open",
    "/open.php",
    "/open.aspx",
    "/o.gif",
    "/wf/open",
    "list-manage.com/track",
    "mailtrack.io",
    "/e2t/to",
    "/trk?",
    "/trk/",
    "/open?",
    "openrate",
    "mandrillapp.com/track",
    "sendgrid.net/wf",
    "/emimp/",
    "pixel.",
    "/pixel",
    "beacon",
    "/tracking/",
    "spacer.gif",
    "/imp?",
    "mailstat",
];

#[derive(Default)]
pub struct Cleaned {
    pub html: String,
    pub designed: bool,
    pub remote: Vec<String>,
    pub trackers: usize,
    pub cids: Vec<String>,
}

fn sanitizer() -> &'static Builder<'static> {
    static BUILDER: OnceLock<Builder<'static>> = OnceLock::new();
    BUILDER.get_or_init(|| {
        let mut builder = Builder::default();
        builder
            .add_tags(EXTRA_TAGS)
            .rm_clean_content_tags(["style"])
            .add_generic_attributes(EXTRA_ATTRIBUTES)
            .url_schemes(HashSet::from(SCHEMES))
            .url_relative(UrlRelative::Deny)
            .link_rel(Some("noopener noreferrer"))
            .strip_comments(true);
        builder
    })
}

fn editor_sanitizer() -> &'static Builder<'static> {
    static BUILDER: OnceLock<Builder<'static>> = OnceLock::new();
    BUILDER.get_or_init(|| {
        let mut builder = Builder::default();
        builder
            .url_schemes(HashSet::from(SCHEMES))
            .add_allowed_classes("div", ["signature"])
            .url_relative(UrlRelative::Deny)
            .link_rel(Some("noopener noreferrer"))
            .strip_comments(true);
        builder
    })
}

/// A draft's text for the editor, with the pictures in it pointing at their
/// files, and the ones it uses.
pub fn clean_editor(html: &str, inline: &HashMap<String, PathBuf>) -> (String, Vec<PathBuf>) {
    let safe = editor_sanitizer().clean(html).to_string();
    let mut used = Vec::new();
    let rewritten = rewrite_str(
        &safe,
        RewriteStrSettings::new().append_element_content_handler(element!("img", |image| {
            let source = image.get_attribute("src").unwrap_or_default();
            image.remove_attribute("src");
            match source.split_once(':') {
                Some(("cid", cid)) => match inline.get(&unescape(cid)) {
                    Some(path) => {
                        image.set_attribute("data-path", &escape(&path.to_string_lossy()))?;
                        let name = path.file_name().unwrap_or_default().to_string_lossy();
                        image.set_attribute("data-name", &escape(&name))?;
                        used.push(path.clone());
                    }
                    None => image.remove(),
                },
                Some(("http" | "https", _)) => image.set_attribute(REMOTE, &source)?,
                _ => image.remove(),
            }
            Ok(())
        })),
    )
    .unwrap_or(safe);
    (rewritten, used)
}

fn strip_css_urls(css: &str) -> String {
    let mut out = String::with_capacity(css.len());
    let bytes = css.as_bytes();
    let lower = css.to_ascii_lowercase();
    let mut i = 0;
    while i < bytes.len() {
        if lower[i..].starts_with("@import") {
            while i < bytes.len() && bytes[i] != b';' && bytes[i] != b'\n' {
                i += 1;
            }
            if i < bytes.len() {
                i += 1;
            }
            continue;
        }
        let needle = if lower[i..].starts_with("url(") {
            Some(4)
        } else if lower[i..].starts_with("image-set(") {
            Some(10)
        } else if lower[i..].starts_with("-webkit-image-set(") {
            Some(18)
        } else {
            None
        };
        if let Some(prefix) = needle {
            i += prefix;
            let mut depth = 1usize;
            while i < bytes.len() && depth > 0 {
                match bytes[i] {
                    b'(' => depth += 1,
                    b')' => depth -= 1,
                    _ => {}
                }
                i += 1;
            }
            out.push_str("none");
            continue;
        }
        let ch = css[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn tiny(value: Option<String>) -> bool {
    value.is_some_and(|value| {
        value
            .trim()
            .trim_end_matches("px")
            .parse::<f32>()
            .is_ok_and(|size| size <= 2.0)
    })
}

fn hidden(style: Option<String>) -> bool {
    style.is_some_and(|style| {
        let style = style.replace(' ', "").to_ascii_lowercase();
        style.contains("display:none")
            || style.contains("width:1px")
            || style.contains("height:1px")
            || style.contains("width:0")
            || style.contains("height:0")
    })
}

fn is_tracker(url: &str) -> bool {
    let url = url.to_ascii_lowercase();
    TRACKERS.iter().any(|pattern| url.contains(pattern))
}

pub fn clean(html: &str, inline: &HashMap<String, PathBuf>) -> Cleaned {
    let safe = sanitizer().clean(html).to_string();
    let designed = {
        let lower = safe.to_ascii_lowercase();
        lower.contains("bgcolor")
            || lower.contains("background")
            || lower.matches("<table").count() > 2
    };
    let remote = RefCell::new(Vec::new());
    let cids = RefCell::new(Vec::new());
    let trackers = RefCell::new(0usize);
    let rewritten = rewrite_str(
        &safe,
        RewriteStrSettings::new()
            .append_element_content_handler(element!("img", |image| {
                let source = unescape(&image.get_attribute("src").unwrap_or_default());
                image.remove_attribute("src");
                image.remove_attribute("srcset");
                match Url::parse(&source) {
                    Ok(url) if url.scheme() == "cid" => {
                        let cid = source.trim().split_once(':').map_or("", |(_, cid)| cid);
                        if let Some(path) = inline.get(cid) {
                            image.set_attribute(FILE, &escape(&path.to_string_lossy()))?;
                            cids.borrow_mut().push(cid.to_owned());
                        }
                    }
                    Ok(url) if matches!(url.scheme(), "http" | "https") => {
                        let tracker = tiny(image.get_attribute("width"))
                            || tiny(image.get_attribute("height"))
                            || hidden(image.get_attribute("style"))
                            || is_tracker(url.as_str());
                        if tracker {
                            *trackers.borrow_mut() += 1;
                            image.remove();
                        } else {
                            image.set_attribute(REMOTE, &escape(url.as_str()))?;
                            remote.borrow_mut().push(url.into());
                        }
                    }
                    _ => {}
                }
                Ok(())
            }))
            .append_element_content_handler(element!("[background]", |element| {
                element.remove_attribute("background");
                Ok(())
            }))
            .append_element_content_handler(element!("[style]", |element| {
                if let Some(style) = element.get_attribute("style") {
                    let cleaned = strip_css_urls(&style);
                    if cleaned != style {
                        element.set_attribute("style", &cleaned)?;
                    }
                }
                Ok(())
            }))
            .append_element_content_handler(text!("style", |chunk| {
                let text = chunk.as_str();
                if !text.is_empty() {
                    let cleaned = strip_css_urls(text);
                    if cleaned != text {
                        chunk.replace(&cleaned, lol_html::html_content::ContentType::Text);
                    }
                }
                Ok(())
            })),
    )
    .unwrap_or_default();
    let mut remote = remote.into_inner();
    remote.dedup();
    Cleaned {
        html: rewritten,
        designed,
        remote,
        trackers: trackers.into_inner(),
        cids: cids.into_inner(),
    }
}
