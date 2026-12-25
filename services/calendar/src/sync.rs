use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::Result;
use chrono::{Local, Utc};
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

/// Keeps every calendar up to date: now, every quarter of an hour, and
/// whenever something asks for it, such as the network coming back. A new
/// day or time zone moves events in what the desktop asked for before.
pub async fn run(hub: Arc<Hub>) {
    let mut subscriptions_read: Option<Instant> = None;
    let mut ask = true;
    let mut clock = None;
    loop {
        let now = Local::now();
        let today = Some((now.date_naive(), *now.offset()));
        if clock != today {
            clock = today;
            hub.changed();
        }
        let forced = hub.take_forced();
        if ask {
            ask = accounts(&hub).await;
        }
        if forced || subscriptions_read.is_none_or(|read| read.elapsed() >= SUBSCRIPTIONS_EVERY) {
            subscriptions(&hub).await;
            subscriptions_read = Some(Instant::now());
        }
        tokio::select! {
            () = tokio::time::sleep(EVERY) => {}
            () = hub.poke.notified() => ask = true,
        }
    }
}

/// Brings the calendars of every account up to date. Says whether to ask for accounts again
/// next time, which starts their service: while there are none, it says when one is added.
async fn accounts(hub: &Hub) -> bool {
    let accounts = match client::calendar_accounts().await {
        Ok(accounts) => accounts,
        Err(refused) if refused.kind.as_deref() == Some("ServiceUnknown") => Vec::new(),
        Err(refused) => {
            eprintln!(
                "Couldn't list the accounts with calendars: {}",
                refused.message
            );
            return true;
        }
    };
    let relisted = {
        let mut state = hub.state();
        let names = accounts
            .iter()
            .map(|account| (account.id.clone(), account.name.clone()))
            .collect();
        let renamed = state.account_names != names;
        state.account_names = names;
        let present: HashSet<&str> = accounts.iter().map(|account| account.id.as_str()).collect();
        let gone = hub.forget(&mut state, |calendar| {
            calendar
                .account()
                .is_some_and(|account| !present.contains(account))
        });
        if gone {
            hub.save_known(&mut state);
        }
        renamed || gone
    };
    if relisted {
        hub.changed();
    }
    for account in &accounts {
        let news = match sync_account(hub, &account.id).await {
            Ok(news) => news,
            Err(error) => set_problem(hub, &account.id, &words(&error)),
        };
        if news {
            hub.changed();
        }
    }
    !accounts.is_empty()
}

fn set_problem(hub: &Hub, account: &str, problem: &str) -> bool {
    eprintln!("Couldn't bring the calendars of {account} up to date: {problem}");
    let mut news = false;
    for calendar in hub
        .state()
        .calendars
        .iter_mut()
        .filter(|calendar| calendar.account() == Some(account))
    {
        news |= calendar.set_problem(Some(problem.to_owned()));
    }
    news
}

async fn offered(account: &str, reach: &Reach) -> Result<Vec<Known>> {
    let Reach { server, auth } = reach.clone();
    let offered = blocking(move || caldav::calendars(&server, &auth)).await?;
    Ok(offered
        .into_iter()
        .map(|offered| Known {
            id: ids::of_remote(account, offered.url.as_str()),
            origin: Origin::Account {
                account: account.to_owned(),
                remote: offered.url.to_string(),
            },
            title: offered.title,
            color: offered.color,
            writable: offered.writable,
            addresses: offered.addresses,
        })
        .collect())
}

/// Brings one calendar's events up to date from where they come from, again
/// when one was changed here meanwhile. What's being written stays as it was
/// found until it's done. Says whether anything changed.
async fn calendar(hub: &Hub, id: &str, reach: &Reach) -> Result<bool> {
    loop {
        let (origin, cached, changes) = {
            let state = hub.state();
            let Some(calendar) = state.get(id) else {
                return Ok(false);
            };
            (
                calendar.known.origin.clone(),
                calendar.contents.clone(),
                calendar.changes,
            )
        };
        let Origin::Account { remote, .. } = origin else {
            return Ok(false);
        };
        let (collection, auth) = (Url::parse(&remote)?, reach.auth.clone());
        let from = Utc::now() - BEHIND;
        let fresh = blocking(move || caldav::sync(&collection, &auth, &cached, from)).await?;
        let _writing = hub.writing.lock().await;
        let mut state = hub.state();
        let Some(calendar) = state.get_mut(id) else {
            return Ok(false);
        };
        if calendar.changes != changes {
            continue;
        }
        let mut news = calendar.set_problem(None);
        if let Some(fresh) = fresh {
            news |= calendar.refresh(fresh);
            hub.save_contents(calendar);
        }
        return Ok(news);
    }
}

/// Brings an account's list of calendars and their events up to date, and says whether
/// anything changed.
pub async fn sync_account(hub: &Hub, account: &str) -> Result<bool> {
    let reach = hub.reach(account).await?;
    let offered = offered(account, &reach).await?;
    let ids: Vec<String> = offered.iter().map(|known| known.id.clone()).collect();
    let mut news = {
        let mut state = hub.state();
        let mut relisted = hub.forget(&mut state, |calendar| {
            calendar.account() == Some(account) && !ids.contains(&calendar.known.id)
        });
        for known in offered {
            let same = state
                .get(&known.id)
                .is_some_and(|calendar| calendar.known == known);
            if same {
                continue;
            }
            relisted = true;
            match state.get_mut(&known.id) {
                Some(calendar) => calendar.known = known,
                None => state
                    .calendars
                    .push(crate::model::Calendar::new(known, Objects::default())),
            }
        }
        if relisted {
            hub.save_known(&mut state);
        }
        relisted
    };
    for id in ids {
        news |= match calendar(hub, &id, &reach).await {
            Ok(news) => news,
            Err(error) => {
                let problem = words(&error);
                eprintln!("Couldn't bring calendar {id} up to date: {problem}");
                hub.state()
                    .get_mut(&id)
                    .is_some_and(|calendar| calendar.set_problem(Some(problem)))
            }
        };
    }
    Ok(news)
}

/// Reads one subscribed calendar again, and says whether anything changed.
pub async fn subscription(hub: &Hub, id: &str) -> Result<bool> {
    let (url, tag) = {
        let state = hub.state();
        let Some(calendar) = state.get(id) else {
            return Ok(false);
        };
        let Origin::Subscription { url } = &calendar.known.origin else {
            return Ok(false);
        };
        (url.clone(), calendar.contents.tag.clone())
    };
    let address = subscription::address(&url)?;
    let fetched = blocking(move || subscription::fetch(&address, tag.as_deref())).await?;
    let mut state = hub.state();
    let Some(calendar) = state.get_mut(id) else {
        return Ok(false);
    };
    let mut news = calendar.set_problem(None);
    if let Some(fetched) = fetched {
        news |= calendar.refresh(fetched.objects);
        hub.save_contents(calendar);
        let known = Known {
            title: fetched
                .title
                .unwrap_or_else(|| calendar.known.title.clone()),
            color: fetched.color,
            ..calendar.known.clone()
        };
        if calendar.known != known {
            calendar.known = known;
            news = true;
            hub.save_known(&mut state);
        }
    }
    Ok(news)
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
        let news = match subscription(hub, &id).await {
            Ok(news) => news,
            Err(error) => {
                let problem = words(&error);
                eprintln!("Couldn't read subscribed calendar {id}: {problem}");
                hub.state()
                    .get_mut(&id)
                    .is_some_and(|calendar| calendar.set_problem(Some(problem)))
            }
        };
        if news {
            hub.changed();
        }
    }
}
