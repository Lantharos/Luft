use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer, files};
use crate::Keyboards;
use crate::l10n::L10N;
use crate::layout::{self, Describe, Export, Layout, Origin};
use crate::sources;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Request {
    System,
    DeadKeys,
    Open { id: String },
    View { id: String },
    Create { name: String, from: Origin },
    Save { layout: Layout },
    Delete { id: String },
    Use { id: String, used: bool },
    Describe(Describe),
    FreeKeysym { id: String, taken: Vec<String> },
    Import,
    Export { id: String, format: Export },
}

fn carry_out_now(request: Request) -> Answer {
    match request {
        Request::System => answer(layout::system()),
        Request::DeadKeys => answer(layout::dead_keys()),
        Request::Open { id } => answer(layout::open(&id)?),
        Request::View { id } => answer(layout::view(&id)?),
        Request::Create { name, from } => answer(layout::create_from(&name, from)?),
        Request::Save { layout } => answer(layout::save(&layout)?),
        Request::Delete { id } => answer(layout::remove(&id)?),
        Request::Use { id, used } => answer(sources::set("xkb", &id, used)?),
        Request::Describe(describe) => answer(layout::describe(&describe)?),
        Request::FreeKeysym { id, taken } => answer(layout::free_keysym(&id, &taken)?),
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
                let title = t!(L10N, "keyboards-layout-import");
                let name = t!(L10N, "keyboards-layout-files");
                match files::choose(&title, &name, &["*"]).await {
                    Ok(Some(path)) => shelf.send(move |shelf| {
                        let layout = layout::import_path(&path);
                        shelf.refresh();
                        done(layout.and_then(answer));
                    }),
                    Ok(None) => done(answer(())),
                    Err(error) => done(Err(error)),
                }
            });
        }
        Request::Export { id, format } => shelf.send(move |_| {
            match layout::contents(&id, format) {
                Ok((contents, name)) => {
                    luft_app::spawn(async move {
                        let title = t!(L10N, "keyboards-layout-export");
                        done(files::save(&title, &name, contents).await.and_then(answer));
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
