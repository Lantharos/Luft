use luft_app::portal::FileChooser;
use luft_app::{Commands, Empty};
use luft_i18n::t;
use sabine::{CommandError, CommandRequest, CommandResponse, CommandResult, SabineWindow};

use super::params::*;
use crate::l10n::L10N;
use crate::mail::files::{self, File};
use crate::services::{cache, compose};
use crate::state::MailmanState;

async fn choose_files(state: MailmanState, Empty {}: Empty) -> Result<Vec<File>, String> {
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
        .inspect(|path| state.allow_file(path))
        .map(|path| File::at(&path))
        .collect())
}

fn describe_files(state: &MailmanState, Paths { paths }: Paths) -> Result<Vec<File>, String> {
    Ok(paths
        .iter()
        .map(std::path::Path::new)
        .filter(|path| state.is_file_allowed(path))
        .map(File::at)
        .collect())
}

fn stash(command: CommandRequest) -> CommandResult {
    let Stash { name } = serde_json::from_value(command.params)
        .map_err(|error| CommandError::new(error.to_string()))?;
    let path = write_stash(&name, &command.body.unwrap_or_default()).map_err(CommandError::new)?;
    Ok(CommandResponse::json(path.into()))
}

fn write_stash(name: &str, bytes: &[u8]) -> Result<String, String> {
    files::write(&cache::new_composing_folder(), name, bytes)
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|error| error.to_string())
}

pub fn register(window: SabineWindow, state: &MailmanState) -> SabineWindow {
    window
        .with("send", state, |state, Send { draft, replaces }| {
            compose::send(state, draft, replaces)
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
        .with(
            "copy_attachments",
            state,
            |state, Attachments { id, indexes }| compose::copy_attachments(state, id, &indexes),
        )
        .with(
            "keep_unfinished",
            state,
            |state, Unfinished { composition }| compose::keep(state, composition),
        )
        .with("unfinished", state, |state, Empty {}| {
            compose::unfinished(state)
        })
        .with("unsubscribe", state, |state, Unsubscribe { id, token }| {
            compose::unsubscribe(state, id, token.as_deref())
        })
        .with_async("choose_files", state, choose_files)
        .with("describe_files", state, describe_files)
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
