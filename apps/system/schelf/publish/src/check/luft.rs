use std::sync::LazyLock;

use regex::Regex;
use toml::{Table, Value};

use super::issues::{Issue, Level};

static LUFT_VERSION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(\d+)\.(\d+)(?:-nightly\.(\d+))?$").unwrap());

/// What's wrong with the `[luft]` of an extension, which has to name the oldest Luft it runs on.
pub fn extension_issues(luft: Option<&Table>) -> Vec<Issue> {
    let inside = luft
        .and_then(|luft| luft.get("inside"))
        .filter(|inside| !inside.is_bool())
        .map(|_| {
            Issue::new(
                Level::Error,
                "extension.toml",
                Some("luft.inside"),
                "luft.inside is true to ask for each release to run inside Luft, or false",
            )
        });
    minimum_issue("extension.toml", luft.and_then(|luft| luft.get("minimum")))
        .into_iter()
        .chain(inside)
        .collect()
}

/// What's wrong with the `[luft]` of an app, which only has one when it needs a newer Luft.
pub fn app_issues(luft: Option<&Table>) -> Option<Issue> {
    minimum_issue("App.toml", luft?.get("minimum"))
}

fn minimum_issue(file: &str, minimum: Option<&Value>) -> Option<Issue> {
    let error = |message: &str| Issue::new(Level::Error, file, Some("luft.minimum"), message);
    match minimum.map(Value::as_str) {
        Some(Some(version)) if LUFT_VERSION.is_match(version) => None,
        Some(_) => Some(error("A Luft version looks like 1.2 or 1.2-nightly.21")),
        None => Some(error("doesn't say the oldest Luft it runs on").hinted(
            "Add [luft] with minimum = \"1.0\", or a nightly such as minimum = \"1.0-nightly.27\".",
        )),
    }
}
