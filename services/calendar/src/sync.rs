use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::Result;
use chrono::{DateTime, Utc};
use luft_accounts::client;
use url::Url;

use crate::bus::words;
use crate::hub::Hub;
use crate::model::{Known, Origin, ids};
use crate::sources::{Reach, blocking, caldav, subscription};
use crate::store::Objects;

const EVERY: Duration = Duration::from_secs(15 * 60);
const SUBSCRIPTIONS_EVERY: Duration = Duration::from_secs(60 * 60);
const BEHIND: chrono::Duration = chrono::Duration::days(400);
const AHEAD: chrono::Duration = chrono::Duration::days(730);

/// The time events are kept for.
pub fn kept_for() -> (DateTime<Utc>, DateTime<Utc>) {
    let now = Utc::now();
    (now - BEHIND, now + AHEAD)
}

/// Keeps every calendar up to date: now, every quarter of an hour, and
/// whenever something asks for it, such as the network coming back.
pub async fn run(hub: Arc<Hub>) {
    let mut subscriptions_read: Option<Instant> = None;
    loop {
        let forced = hub.take_forced();
        accounts(&hub).await;
        if forced || subscriptions_read.is_none_or(|read| read.elapsed() >= SUBSCRIPTIONS_EVERY) {
            subscriptions(&hub).await;
            subscriptions_read = Some(Instant::now());
        }
        tokio::select! {
            () = tokio::time::sleep(EVERY) => {}
            () = hub.poke.notified() => {}
        }
    }
}

async fn accounts(hub: &Arc<Hub>) {
    let accounts = match client::calendar_accounts().await {
        Ok(accounts) => accounts,
        Err(refused) if refused.kind.as_deref() == Some("ServiceUnknown") => Vec::new(),
        Err(refused) => {
            eprintln!(
                "Couldn't list the accounts with calendars: {}",
                refused.message
            );
            return;
        }
    };
    {
        let mut state = hub.state();
        state.account_names = accounts
            .iter()
            .map(|account| (account.id.clone(), account.name.clone()))
            .collect();
        let present: HashSet<&str> = accounts.iter().map(|account| account.id.as_str()).collect();
        let gone: Vec<String> = state
            .calendars
            .iter()
            .filter(|calendar| {
                calendar
                    .account()
                    .is_some_and(|account| !present.contains(account))
            })
            .map(|calendar| calendar.id().to_owned())
            .collect();
        if !gone.is_empty() {
            state
                .calendars
                .retain(|calendar| !gone.iter().any(|id| id == calendar.id()));
            gone.iter().for_each(|id| hub.forget_contents(id));
            hub.save_known(&mut state);
        }
    }
    hub.changed();
    for account in accounts {
        if let Err(error) = sync_account(hub, &account.id).await {
            set_problem(hub, &account.id, &words(&error));
        }
        hub.changed();
    }
}

fn set_problem(hub: &Hub, account: &str, problem: &str) {
    eprintln!("Couldn't bring the calendars of {account} up to date: {problem}");
    let mut state = hub.state();
    for calendar in state
        .calendars
        .iter_mut()
        .filter(|calendar| calendar.account() == Some(account))
    {
        calendar.problem = Some(problem.to_owned());
    }
}

async fn offered(account: &str, reach: &Reach) -> Result<Vec<Known>> {
    let origin = |remote: String, graph: bool| Origin::Account {
        account: account.to_owned(),
        remote,
        graph,
    };
    Ok(match reach.clone() {
        Reach::Caldav { server, auth } => blocking(move || caldav::calendars(&server, &auth))
            .await?
            .into_iter()
            .map(|offered| Known {
                id: ids::of_remote(account, offered.url.as_str()),
                origin: origin(offered.url.to_string(), false),
                title: offered.title,
                color: offered.color,
                writable: offered.writable,
                addresses: offered.addresses,
            })
            .collect(),
        Reach::Graph(graph) => blocking(move || graph.calendars())
            .await?
            .into_iter()
            .map(|offered| Known {
                id: ids::of_remote(account, &offered.id),
                origin: origin(offered.id, true),
                title: offered.title,
                color: offered.color,
                writable: offered.writable,
                addresses: Vec::new(),
            })
            .collect(),
    })
}

/// Brings one calendar's events up to date from where they come from, again
/// when one was changed here meanwhile.
async fn calendar(hub: &Hub, id: &str, reach: &Reach) -> Result<()> {
    loop {
        let (origin, cached, changes) = {
            let state = hub.state();
            let Some(calendar) = state.get(id) else {
                return Ok(());
            };
            (
                calendar.known.origin.clone(),
                calendar.contents.clone(),
                calendar.changes,
            )
        };
        let Origin::Account { remote, .. } = origin else {
            return Ok(());
        };
        let (from, to) = kept_for();
        let fresh: Option<Objects> = match reach.clone() {
            Reach::Caldav { auth, .. } => {
                let collection = Url::parse(&remote)?;
                blocking(move || caldav::sync(&collection, &auth, &cached, from)).await?
            }
            Reach::Graph(graph) => {
                Some(blocking(move || graph.sync(&remote, &cached, from, to)).await?)
            }
        };
        let mut state = hub.state();
        let Some(calendar) = state.get_mut(id) else {
            return Ok(());
        };
        if calendar.changes != changes {
            continue;
        }
        calendar.problem = None;
        if let Some(fresh) = fresh {
            calendar.contents = fresh;
            hub.save_contents(calendar);
        }
        return Ok(());
    }
}

/// Brings an account's list of calendars and their events up to date.
pub async fn sync_account(hub: &Hub, account: &str) -> Result<()> {
    let reach = hub.reach(account).await?;
    let offered = offered(account, &reach).await?;
    let ids: Vec<String> = offered.iter().map(|known| known.id.clone()).collect();
    {
        let mut state = hub.state();
        state.calendars.retain(|calendar| {
            calendar.account() != Some(account) || ids.contains(&calendar.known.id)
        });
        for known in offered {
            match state.get_mut(&known.id) {
                Some(calendar) => calendar.known = known,
                None => state
                    .calendars
                    .push(crate::model::Calendar::new(known, Objects::default())),
            }
        }
        hub.save_known(&mut state);
    }
    for id in ids {
        if let Err(error) = calendar(hub, &id, &reach).await {
            let problem = words(&error);
            eprintln!("Couldn't bring calendar {id} up to date: {problem}");
            if let Some(calendar) = hub.state().get_mut(&id) {
                calendar.problem = Some(problem);
            }
        }
    }
    Ok(())
}

/// Reads one subscribed calendar again.
pub async fn subscription(hub: &Hub, id: &str) -> Result<()> {
    let (url, tag) = {
        let state = hub.state();
        let Some(calendar) = state.get(id) else {
            return Ok(());
        };
        let Origin::Subscription { url } = &calendar.known.origin else {
            return Ok(());
        };
        (url.clone(), calendar.contents.tag.clone())
    };
    let address = subscription::address(&url)?;
    let fetched = blocking(move || subscription::fetch(&address, tag.as_deref())).await?;
    let mut state = hub.state();
    let Some(calendar) = state.get_mut(id) else {
        return Ok(());
    };
    calendar.problem = None;
    if let Some(fetched) = fetched {
        if let Some(title) = fetched.title {
            calendar.known.title = title;
        }
        calendar.known.color = fetched.color;
        calendar.contents = fetched.objects;
        hub.save_contents(calendar);
        hub.save_known(&mut state);
    }
    Ok(())
}

async fn subscriptions(hub: &Hub) {
    let ids: Vec<String> = hub
        .state()
        .settings
        .subscriptions
        .iter()
        .map(|subscription| subscription.id.clone())
        .collect();
    for id in ids {
        if let Err(error) = subscription(hub, &id).await {
            let problem = words(&error);
            eprintln!("Couldn't read subscribed calendar {id}: {problem}");
            if let Some(calendar) = hub.state().get_mut(&id) {
                calendar.problem = Some(problem);
            }
        }
        hub.changed();
    }
}
