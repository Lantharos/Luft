use luft_app::portal::FileChooser;
use luft_app::{Commands, Empty};
use luft_i18n::t;
use sabine::{CommandError, CommandRequest, CommandResponse, CommandResult, SabineWindow};
use serde::Serialize;
use specta::Type;

use super::params::*;
use crate::l10n::L10N;
use crate::services::{cache, compose};
use crate::state::MailmanState;

#[derive(Serialize, Type)]
struct Chosen {
    path: String,
    name: String,
    size: u64,
}

fn chosen(path: &std::path::Path) -> Chosen {
    Chosen {
        size: std::fs::metadata(path)
            .map(|metadata| metadata.len())
            .unwrap_or(0),
        name: path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default(),
        path: path.to_string_lossy().into_owned(),
    }
}

async fn choose_files(Empty {}: Empty) -> Result<Vec<Chosen>, String> {
    let chooser = FileChooser {
        title: &t!(L10N, "mailman-dialog-attach"),
        multiple: true,
        ..FileChooser::default()
    };
    Ok(chooser
        .open()
        .await?
        .iter()
        .filter_map(|uri| luft_app::portal::uri_path(uri))
        .map(|path| chosen(&path))
        .collect())
}

fn describe_files(Paths { paths }: Paths) -> Result<Vec<Chosen>, String> {
    Ok(paths
        .iter()
        .map(|path| chosen(std::path::Path::new(path)))
        .filter(|file| std::path::Path::new(&file.path).is_file())
        .collect())
}

fn stash(command: CommandRequest) -> CommandResult {
    let Stash { name } = serde_json::from_value(command.params)
        .map_err(|error| CommandError::new(error.to_string()))?;
    let path = write_stash(&name, &command.body.unwrap_or_default()).map_err(CommandError::new)?;
    Ok(CommandResponse::json(path.into()))
}

fn write_stash(name: &str, bytes: &[u8]) -> Result<String, String> {
    let folder = cache::new_composing_folder();
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    let path = folder.join(name.replace(['/', '\\'], "_"));
    std::fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

pub fn register(window: SabineWindow, state: &MailmanState) -> SabineWindow {
    window
        .with("send", state, |state, Send { draft }| {
            compose::send(state, draft)
        })
        .with("cancel_send", state, |state, Id { id }| {
            compose::cancel(state, id)
        })
        .with(
            "save_draft",
            state,
            |state, SaveDraft { draft, replaces }| compose::save_draft(state, draft, replaces),
        )
        .with("reopen_draft", state, |state, Id { id }| {
            compose::reopen(state, id)
        })
        .with("unsubscribe", state, |state, Unsubscribe { id, token }| {
            compose::unsubscribe(state, id, token.as_deref())
        })
        .command_async("choose_files", choose_files)
        .command("describe_files", describe_files)
        .bridge_handler("stash_file", stash)
        .with("templates", state, |state, Empty {}| {
            state.store.templates()
        })
        .with(
            "save_template",
            state,
            |state, Template { id, name, body }| state.store.save_template(id, &name, &body),
        )
        .with("delete_template", state, |state, Id { id }| {
            state.store.delete_template(id)
        })
}
