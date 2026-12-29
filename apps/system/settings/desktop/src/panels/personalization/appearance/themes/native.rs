use super::{
    ThemeId, archive, blocking, export, files::failed, import_path, keys::LOOK, library, ops,
};
use crate::L10N;
use luft_i18n::t;
use serde::Deserialize;
use serde_json::{Value, json};
use std::path::PathBuf;

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Action {
    Apply(String),
    Restore(ops::Snapshot),
    Save(String),
    Update(String),
    Rename { id: String, name: String },
    Duplicate(String),
    Delete(String),
    FromWallpaper { path: PathBuf, name: String },
    Export(String),
    Import(Option<PathBuf>),
}

pub async fn overview() -> Result<Value, String> {
    blocking(|source, folders| {
        Ok(json!({
            "library": library::list(source, folders).with_previews(),
            "current": source.capture(LOOK)
        }))
    })
    .await
}

pub async fn run(command: Value) -> Result<Value, String> {
    let action: Action = serde_json::from_value(command).map_err(failed)?;
    match action {
        Action::Export(id) => export(ThemeId { id }).await.map(Value::Bool),
        Action::Import(path) => {
            let path = match path {
                Some(path) => Some(path),
                None => import_path().await?,
            };
            let Some(path) = path else {
                return Ok(Value::Null);
            };
            blocking(move |source, folders| {
                archive::install(source, folders, &path).map(Value::String)
            })
            .await
        }
        action => {
            blocking(move |source, folders| {
                match action {
                    Action::Apply(id) => return Ok(json!(ops::apply(source, folders, &id)?)),
                    Action::Restore(snapshot) => ops::restore(source, folders, &snapshot)?,
                    Action::Save(name) => {
                        return ops::save(source, folders, &name).map(Value::String);
                    }
                    Action::Update(id) => ops::update(source, folders, &id)?,
                    Action::Rename { id, name } => ops::rename(folders, &id, &name)?,
                    Action::Duplicate(id) => {
                        let name = t!(L10N, "desktop-themes-copy", name = folders.find(&id)?.name);
                        return ops::duplicate(folders, &id, &name).map(Value::String);
                    }
                    Action::Delete(id) => ops::delete(folders, &id)?,
                    Action::FromWallpaper { path, name } => {
                        return ops::from_wallpaper(source, folders, &path, &name)
                            .map(Value::String);
                    }
                    Action::Import(_) | Action::Export(_) => unreachable!(),
                }
                Ok(Value::Null)
            })
            .await
        }
    }
}
