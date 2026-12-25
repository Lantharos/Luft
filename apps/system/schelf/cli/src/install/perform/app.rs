use futures_util::StreamExt;
use luft_dbus::runtime::block_on;
use luft_dbus::{self as dbus, failed};
use luft_i18n::t;
use luft_software::progress::{Progress, Stage};
use luft_software::task::Cancel;
use schelf_core::operations::bus::{NAME, SchelfProxy};
use schelf_core::operations::{OperationState, Outcome, Request};
use zbus::fdo::DBusProxy;
use zbus::names::BusName;

use super::{Failure, Report};
use crate::install::terminal::board::Update;
use crate::l10n::L10N;

pub async fn connect() -> Option<SchelfProxy<'static>> {
    let connection = dbus::session().await.ok()?;
    let name = BusName::try_from(NAME).ok()?;
    let open = DBusProxy::new(connection)
        .await
        .ok()?
        .name_has_owner(name)
        .await
        .ok()?;
    if !open {
        return None;
    }
    SchelfProxy::new(connection).await.ok()
}

fn update(state: &str, stage: &str, fraction: f64) -> Update {
    if state == OperationState::Queued.name() {
        return Update::Queued;
    }
    Update::Progress(Progress::new(
        Stage::named(stage).unwrap_or(Stage::Preparing),
        (fraction >= 0.0).then_some(fraction as f32),
    ))
}

async fn follow(
    proxy: &SchelfProxy<'static>,
    request: &str,
    report: Report<'_>,
    cancel: &Cancel,
) -> Result<(), Failure> {
    let mut changes = proxy.receive_changed().await.map_err(failed)?;
    let mut finishes = proxy.receive_finished().await.map_err(failed)?;
    let mut owners = proxy
        .inner()
        .receive_owner_changed()
        .await
        .map_err(failed)?;
    let id = proxy
        .start(request)
        .await
        .map_err(|error| dbus::explain(&error))?;
    let stopper = proxy.clone();
    let wait = async {
        loop {
            tokio::select! {
                Some(change) = changes.next() => {
                    let change = change.args().map_err(failed)?;
                    if change.id == id {
                        report(update(&change.state, &change.stage, change.fraction));
                    }
                }
                Some(finish) = finishes.next() => {
                    let finish = finish.args().map_err(failed)?;
                    if finish.id == id {
                        return match finish.outcome.as_str() {
                            outcome if outcome == Outcome::Failed.name() => Err(Failure::Failed(finish.error)),
                            outcome if outcome == Outcome::Cancelled.name() => Err(Failure::Cancelled),
                            _ => Ok(()),
                        };
                    }
                }
                Some(owner) = owners.next() => {
                    if owner.is_none() {
                        return Err(Failure::Failed(t!(L10N, "cli-perform-app-closed")));
                    }
                }
                else => return Err(Failure::Failed(t!(L10N, "cli-perform-app-closed"))),
            }
        }
    };
    let stop = move || {
        let stopper = stopper.clone();
        luft_dbus::runtime::spawn(async move {
            let _ = stopper.cancel(id).await;
        });
    };
    match cancel.while_awaiting(stop, wait).await {
        Some(result) => result,
        None => {
            let _ = proxy.cancel(id).await;
            Err(Failure::Cancelled)
        }
    }
}

pub fn run(
    proxy: &SchelfProxy<'static>,
    request: &Request,
    report: Report,
    cancel: &Cancel,
) -> Result<(), Failure> {
    let request = serde_json::to_string(request).map_err(|error| error.to_string())?;
    block_on(follow(proxy, &request, report, cancel))
}
