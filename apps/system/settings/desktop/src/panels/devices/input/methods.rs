use std::fs;
use std::process::Command;

use roxmltree::{Document, Node};
use serde::Serialize;
use specta::Type;
use tokio::task::spawn_blocking;

pub const COMPONENTS: &str = "/usr/share/ibus/component";
const XKB_PREFIX: &str = "xkb:";

#[derive(Debug, PartialEq, Serialize, Type)]
pub struct InputMethod {
    id: String,
    name: String,
    language: String,
}

fn text(node: Node, tag: &str) -> Option<String> {
    let text = node
        .children()
        .find(|child| child.has_tag_name(tag))?
        .text()?
        .trim();
    (!text.is_empty()).then(|| text.to_owned())
}

fn engine(node: Node) -> Option<InputMethod> {
    let id = text(node, "name").filter(|id| !id.starts_with(XKB_PREFIX))?;
    Some(InputMethod {
        name: text(node, "longname").unwrap_or_else(|| id.clone()),
        language: text(node, "language").unwrap_or_default(),
        id,
    })
}

fn listed(command: &str) -> Option<String> {
    let mut words = gio::glib::shell_parse_argv(command).ok()?.into_iter();
    let output = Command::new(words.next()?).args(words).output().ok()?;
    String::from_utf8(output.stdout).ok()
}

fn engines(component: &str) -> Vec<InputMethod> {
    let Ok(document) = Document::parse(component) else {
        return Vec::new();
    };
    document
        .descendants()
        .filter(|node| node.has_tag_name("engines"))
        .flat_map(|list| {
            let written = list.children().filter(|child| child.has_tag_name("engine"));
            let mut engines: Vec<InputMethod> = written.filter_map(engine).collect();
            if let Some(list) = list.attribute("exec").and_then(listed) {
                engines.extend(self::engines(&list));
            }
            engines
        })
        .collect()
}

fn read() -> Result<Vec<InputMethod>, String> {
    let mut methods: Vec<InputMethod> = fs::read_dir(COMPONENTS)
        .map_err(|error| error.to_string())?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "xml"))
        .filter_map(|path| fs::read_to_string(path).ok())
        .flat_map(|component| engines(&component))
        .collect();
    methods.sort_by_cached_key(|method| method.name.to_lowercase());
    Ok(methods)
}

pub async fn all() -> Result<Vec<InputMethod>, String> {
    spawn_blocking(read)
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn method(id: &str, name: &str, language: &str) -> InputMethod {
        InputMethod {
            id: id.into(),
            name: name.into(),
            language: language.into(),
        }
    }

    #[test]
    fn a_component_lists_its_engines_itself_or_through_its_program() {
        let component = r#"<component><name>one</name><engines>
            <engine><name>xkb:us::eng</name><longname>English (US)</longname></engine>
            <engine><name>pinyin</name><language>zh</language></engine>
        </engines></component>"#;
        assert_eq!(engines(component), [method("pinyin", "pinyin", "zh")]);
        let component = r#"<component><engines exec="echo '&lt;engines&gt;&lt;engine&gt;&lt;name&gt;mozc&lt;/name&gt;&lt;longname&gt;Mozc&lt;/longname&gt;&lt;/engine&gt;&lt;/engines&gt;'"/></component>"#;
        assert_eq!(engines(component), [method("mozc", "Mozc", "")]);
    }
}
