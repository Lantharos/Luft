use std::sync::LazyLock;

use regex::Regex;
use toml::{Table, Value};

use crate::error::{Error, Result};

/// What builds an app that describes itself in App.toml.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Toolkit {
    Sabine,
    Adler,
}

impl Toolkit {
    pub fn name(self) -> &'static str {
        match self {
            Self::Sabine => "Sabine",
            Self::Adler => "Adler",
        }
    }

    /// The format its apps are published in.
    pub fn format(self) -> &'static str {
        match self {
            Self::Sabine => "sabine",
            Self::Adler => "appimage",
        }
    }

    /// The toolkit of the app whose Cargo.toml this is.
    pub fn of(cargo: Option<&str>) -> Self {
        let adler = cargo
            .and_then(|cargo| cargo.parse::<Table>().ok())
            .is_some_and(|cargo| {
                let workspace = cargo.get("workspace").and_then(Value::as_table);
                [
                    cargo.get("dependencies"),
                    workspace.and_then(|workspace| workspace.get("dependencies")),
                ]
                .into_iter()
                .flatten()
                .any(|dependencies| dependencies.get("adler").is_some())
            });
        if adler { Self::Adler } else { Self::Sabine }
    }
}

/// An app as its App.toml describes it.
#[derive(Clone, Debug, PartialEq)]
pub struct AppManifest {
    pub toolkit: Toolkit,
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub sandbox: bool,
    pub updates_provider: Option<String>,
    pub luft: Option<Table>,
}

fn text(table: Option<&Table>, key: &str) -> Option<String> {
    table?.get(key)?.as_str().map(str::to_owned)
}

pub fn read_manifest(source: &str, toolkit: Toolkit) -> Result<AppManifest> {
    let file: Table = source
        .parse()
        .map_err(|error: toml::de::Error| Error::Other(error.message().to_owned()))?;
    let app = file.get("app").and_then(Value::as_table);
    let (Some(id), Some(name)) = (
        text(app, "id").filter(|id| !id.is_empty()),
        text(app, "name").filter(|name| !name.is_empty()),
    ) else {
        return Err(Error::Other("App.toml needs [app] id and name".into()));
    };
    Ok(AppManifest {
        toolkit,
        id,
        name,
        description: text(app, "description"),
        icon: text(app, "icon"),
        sandbox: file.contains_key("sandbox"),
        updates_provider: text(file.get("updates").and_then(Value::as_table), "provider"),
        luft: file.get("luft").and_then(Value::as_table).cloned(),
    })
}

static TABLE_HEADER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s*\[([^\]]+)\]\s*(#.*)?$").unwrap());
static REPLACED_KEYS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s*(provider|repository|url|public_key)\s*=").unwrap());

/// App.toml with its updates coming from Schelf, keeping everything else.
pub fn follow_schelf_updates(text: &str) -> String {
    let lines: Vec<&str> = text.split('\n').collect();
    let header = |line: &str| {
        TABLE_HEADER
            .captures(line)
            .map(|found| found[1].trim().to_owned())
    };
    let Some(start) = lines
        .iter()
        .position(|line| header(line).as_deref() == Some("updates"))
    else {
        return format!(
            "{}\n\n[updates]\nprovider = \"schelf\"\n",
            text.trim_end_matches('\n')
        );
    };
    let end = lines
        .iter()
        .enumerate()
        .skip(start + 1)
        .find(|(_, line)| TABLE_HEADER.is_match(line))
        .map_or(lines.len(), |(index, _)| index);
    let body = lines[start + 1..end]
        .iter()
        .filter(|line| !REPLACED_KEYS.is_match(line));
    lines[..=start]
        .iter()
        .copied()
        .chain(std::iter::once("provider = \"schelf\""))
        .chain(body.copied())
        .chain(lines[end..].iter().copied())
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_an_updates_table_when_there_is_none() {
        assert_eq!(
            follow_schelf_updates("[app]\nid = \"a.b.C\"\nname = \"C\"\n"),
            "[app]\nid = \"a.b.C\"\nname = \"C\"\n\n[updates]\nprovider = \"schelf\"\n"
        );
    }

    #[test]
    fn replaces_another_provider_and_its_source_keeping_the_rest() {
        let before = "[app]\nid = \"a.b.C\"\nname = \"C\"\n\n[updates]\nprovider = \"github\"\nrepository = \"alice/c\"\npublic_key = \"abc\"\npolicy = \"notify\"\n\n[sandbox]\nnetwork = false";
        let after = follow_schelf_updates(before);
        assert_eq!(
            after,
            "[app]\nid = \"a.b.C\"\nname = \"C\"\n\n[updates]\nprovider = \"schelf\"\npolicy = \"notify\"\n\n[sandbox]\nnetwork = false"
        );
        let read = read_manifest(&after, Toolkit::Sabine).unwrap();
        assert_eq!(read.updates_provider.as_deref(), Some("schelf"));
        assert!(read.sandbox);
    }

    #[test]
    fn needs_an_id_and_a_name() {
        assert!(matches!(
            read_manifest("[app]\nid = \"a.b.C\"", Toolkit::Adler),
            Err(Error::Other(message)) if message.contains("id and name")
        ));
    }
}
