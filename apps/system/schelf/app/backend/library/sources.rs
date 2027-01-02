use std::cell::{Cell, RefCell};

use adler::{State, Type, blocking, command};
use luft_policy::{MANAGED, Policy};
use luft_software::http::missing;
use luft_software::system::repositories::{self, Described, Draft};
use luft_software::system::system_packages;
use schelf_core::library::sources::{self, AddedSource, CheckedSource};
use schelf_core::operations::Job;
use serde::Serialize;

use super::super::queue::plans::{Plan, Plans};
use super::super::{lasting, preview};

/// The source that was looked at last, to be added only as it was then.
#[derive(Default)]
pub struct Reviewed {
    draft: RefCell<Option<Draft>>,
    revision: Cell<u32>,
}

/// What a source is, before it's trusted.
#[derive(Serialize, Type)]
pub struct Checked {
    revision: u32,
    added: bool,
    described: Described,
}

/// The sources of system packages that were added, each of which the plan `source/` and its file
/// removes.
#[command]
pub async fn list_sources(plans: State<Plans>) -> Result<Vec<AddedSource>, String> {
    let added = blocking(sources::list).await?;
    plans.replace(
        "source/",
        added.iter().map(|source| {
            let file = source.file.clone();
            let id = format!("source/{file}");
            (id, Plan::new(Job::RemoveRepository { file }, None))
        }),
    );
    Ok(added)
}

/// Reads the source at an address.
#[command]
pub async fn check_source(reviewed: State<Reviewed>, address: String) -> Result<Checked, String> {
    preview::refuse()?;
    reviewed.draft.replace(None);
    let CheckedSource {
        draft,
        described,
        added,
    } = blocking(move || CheckedSource::check(repositories::fetch(address.trim())?)).await?;
    let revision = reviewed.revision.get() + 1;
    reviewed.revision.set(revision);
    reviewed.draft.replace((!added).then_some(draft));
    Ok(Checked {
        revision,
        added,
        described,
    })
}

/// Adds the source that was read as `revision`.
#[command]
pub async fn trust_source(reviewed: State<Reviewed>, revision: u32) -> Result<(), String> {
    preview::refuse()?;
    if !Policy::load().software.package_sources {
        return Err(MANAGED.to_owned());
    }
    let draft = reviewed.draft.borrow().clone();
    let draft = draft
        .filter(|_| reviewed.revision.get() == revision)
        .ok_or_else(missing)?;
    lasting(async move { system_packages::add_repository(&draft).await }).await
}
