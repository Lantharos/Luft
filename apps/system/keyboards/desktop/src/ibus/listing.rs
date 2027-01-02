use crate::method::{MethodEntry, engine_name};

const VERSION: &str = env!("CARGO_PKG_VERSION");
const LICENSE: &str = "MIT";
const AUTHOR: &str = "Keyboards";
const ICON: &str = "input-keyboard-symbolic";
const LAYOUT: &str = "default";
const LANGUAGE_NEUTRAL: &str = "other";

fn symbol(method: &MethodEntry) -> String {
    let label = method.label.trim();
    if label.is_empty() {
        method.name.chars().take(2).collect()
    } else {
        label.to_owned()
    }
}

fn element(tag: &str, text: &str) -> String {
    let text = text
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!("<{tag}>{text}</{tag}>\n")
}

fn engine(method: &MethodEntry) -> String {
    let language = if method.language.is_empty() {
        LANGUAGE_NEUTRAL
    } else {
        &method.language
    };
    let fields = [
        ("name", engine_name(&method.id).as_str()),
        ("longname", &method.name),
        ("description", &method.name),
        ("language", language),
        ("license", LICENSE),
        ("author", AUTHOR),
        ("icon", ICON),
        ("layout", LAYOUT),
        ("symbol", &symbol(method)),
        ("version", VERSION),
    ]
    .map(|(tag, text)| element(tag, text))
    .concat();
    format!("<engine>\n{fields}</engine>\n")
}

pub fn engines(methods: &[MethodEntry]) -> String {
    let engines: String = methods.iter().map(engine).collect();
    format!("<engines>\n{engines}</engines>\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_read_back_as_they_were_written() {
        let method = MethodEntry {
            id: "abc".into(),
            name: "A & <B>".into(),
            label: String::new(),
            language: String::new(),
        };
        let engines = engines(&[method]);
        let document = roxmltree::Document::parse(&engines).expect("the list is XML");
        let text = |tag| {
            let mut nodes = document.descendants();
            nodes.find(|node| node.has_tag_name(tag))?.text()
        };
        assert_eq!(text("name"), Some("keyboards:abc"));
        assert_eq!(text("longname"), Some("A & <B>"));
        assert_eq!(text("symbol"), Some("A "));
    }
}
