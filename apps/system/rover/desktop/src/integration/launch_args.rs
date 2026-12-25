use luft_app::Activation;
use serde::Serialize;
use specta::Type;
use url::Url;

pub const REVEAL: &str = "--reveal";
pub const PROPERTIES: &str = "--properties";
const TRASH: &str = "trash:///";

#[derive(Clone, Serialize, Type)]
pub struct Launch {
    paths: Vec<String>,
    reveal: bool,
    properties: bool,
}

pub fn resolve(activation: &Activation) -> Launch {
    let mut paths: Vec<String> = Vec::new();
    for path in activation
        .arguments()
        .iter()
        .filter_map(|argument| target(activation, argument))
    {
        if !paths.contains(&path) {
            paths.push(path);
        }
    }
    let asked = |flag| {
        activation
            .arguments()
            .iter()
            .any(|argument| argument == flag)
    };
    Launch {
        paths,
        reveal: asked(REVEAL),
        properties: asked(PROPERTIES),
    }
}

fn target(activation: &Activation, argument: &str) -> Option<String> {
    if argument == TRASH {
        return Some(argument.to_owned());
    }
    if let Ok(url) = Url::parse(argument)
        && url.scheme() != "file"
        && url.has_host()
    {
        return Some(argument.to_owned());
    }
    let path = activation.path(argument)?;
    let path = path.canonicalize().unwrap_or(path);
    Some(path.to_string_lossy().into_owned())
}
