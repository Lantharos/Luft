use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer, files};
use crate::Keyboards;
use crate::l10n::L10N;
use crate::method::{self, SavedMethod, definition};
use crate::sources;

const PATTERNS: [&str; 3] = ["*.toml", "*.mim", "*.txt"];

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    Open { id: String },
    Create { name: String },
    Save { method: SavedMethod },
    Delete { id: String },
    Use { id: String, used: bool },
    Import,
    Export { id: String },
}

fn carry_out_now(request: Request) -> Answer {
    match request {
        Request::Open { id } => answer(method::open(&id)?),
        Request::Create { name } => answer(method::create(definition::Method::named(&name))?),
        Request::Save { method } => answer(method::save(&method)?),
        Request::Delete { id } => answer(method::remove(&id)?),
        Request::Use { id, used } => answer(sources::set("ibus", &method::engine_name(&id), used)?),
        Request::Import | Request::Export { .. } => unreachable!("these wait for a file"),
    }
}

pub fn carry_out(
    keyboards: &Keyboards,
    request: Request,
    done: impl FnOnce(Answer) + Send + 'static,
) {
    let shelf = keyboards.shelf.clone();
    match request {
        Request::Import => {
            luft_app::spawn(async move {
                let title = t!(L10N, "keyboards-method-import");
                let name = t!(L10N, "keyboards-method-files");
                match files::choose(&title, &name, &PATTERNS).await {
                    Ok(Some(path)) => shelf.send(move |shelf| {
                        let method = method::import_path(&path);
                        shelf.refresh();
                        done(method.and_then(answer));
                    }),
                    Ok(None) => done(answer(())),
                    Err(error) => done(Err(error)),
                }
            });
        }
        Request::Export { id } => shelf.send(move |_| {
            match definition::load(&id) {
                Ok(method) => {
                    luft_app::spawn(async move {
                        let title = t!(L10N, "keyboards-method-export");
                        let contents = method.to_text().into_bytes();
                        let saved = files::save(&title, &format!("{id}.toml"), contents).await;
                        done(saved.and_then(answer));
                    });
                }
                Err(error) => done(Err(error)),
            };
        }),
        request => shelf.send(move |shelf| {
            let changes = matches!(
                request,
                Request::Create { .. } | Request::Save { .. } | Request::Delete { .. }
            );
            let answer = carry_out_now(request);
            if changes {
                shelf.refresh();
            }
            done(answer);
        }),
    }
}
