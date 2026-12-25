use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, ToSocketAddrs};
use std::path::Path;

use luft_app::{block_on, portal};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::events::CHANGED;
use crate::l10n::L10N;
use crate::mail::compose::{self, Built, Composition, Draft, Sender};
use crate::mail::envelope::Address;
use crate::mail::files::{self, File};
use crate::mail::render;
use crate::mail::reopen::{self, Reopened};
use crate::protocols::net;
use crate::services::cache;
use crate::state::MailmanState;
use crate::store::{Identity, Located, Origin, Outgoing, Role, Sent, now};
use crate::sync::Operation;

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Queued {
    id: i64,
    send_at: i64,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Unsubscribed {
    Done,
    Opened,
}

fn is_address(address: &str) -> bool {
    address.rsplit_once('@').is_some_and(|(local, domain)| {
        !local.is_empty()
            && !local.starts_with('*')
            && domain.contains('.')
            && !address
                .contains(|character: char| character.is_whitespace() || "<>,;".contains(character))
    })
}

fn covers(identity: &Identity, address: &str) -> bool {
    match identity.address.strip_prefix("*@") {
        Some(domain) => address
            .rsplit_once('@')
            .is_some_and(|(_, at)| at.eq_ignore_ascii_case(domain)),
        None => identity.address == address,
    }
}

fn sender(state: &MailmanState, draft: &Draft) -> Result<Sender, String> {
    let account = state
        .store
        .account(draft.account)?
        .ok_or_else(|| t!(L10N, "mailman-error-that-account-gone"))?;
    let identity = state
        .store
        .identity(draft.identity)?
        .filter(|identity| identity.account == account.id)
        .ok_or_else(|| t!(L10N, "mailman-error-address-not-allowed"))?;
    let address = draft
        .from
        .as_deref()
        .map(str::trim)
        .filter(|from| !from.is_empty())
        .map_or_else(|| identity.address.clone(), str::to_lowercase);
    if !is_address(&address) {
        return Err(t!(L10N, "mailman-error-pick-address"));
    }
    let own = state
        .store
        .identities()?
        .iter()
        .any(|candidate| candidate.account == account.id && covers(candidate, &address));
    if !own && !account.custom_from {
        return Err(t!(L10N, "mailman-error-own-addresses-only"));
    }
    Ok(Sender {
        from: Address {
            name: identity.name,
            address,
        },
        reply_to: identity.reply_to,
        on_behalf_of: (!own).then_some(account.email),
    })
}

fn check_attachments(state: &MailmanState, draft: &Draft) -> Result<(), String> {
    for attached in &draft.attachments {
        if !state.is_file_allowed(Path::new(&attached.path)) {
            return Err(format!(
                "{} isn't an attachment you picked for this message.",
                attached.name
            ));
        }
    }
    Ok(())
}

fn public_ipv4(ip: Ipv4Addr) -> bool {
    let octets = ip.octets();
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_documentation()
        || ip.is_unspecified()
        || ip.is_multicast()
        || (octets[0] == 100 && (octets[1] & 0b1100_0000) == 64)
        || (octets[0] == 192 && octets[1] == 0 && octets[2] == 0)
        || (octets[0] == 198 && (octets[1] == 18 || octets[1] == 19))
        || octets[0] >= 240)
}

fn public_ipv6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return public_ipv4(v4);
    }
    let segments = ip.segments();
    !(ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        || (segments[0] & 0xfe00) == 0xfc00
        || (segments[0] & 0xffc0) == 0xfe80
        || (segments[0] == 0x2001 && segments[1] == 0x0db8))
}

fn check_public_https(raw: &str) -> Result<url::Url, String> {
    let parsed = url::Url::parse(raw).map_err(|error| error.to_string())?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("One-click unsubscribe requires an HTTPS address.".into());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "The unsubscribe address has no host.".to_owned())?;
    let port = parsed.port_or_known_default().unwrap_or(443);
    let addrs: Vec<_> = (host, port)
        .to_socket_addrs()
        .map_err(|error| error.to_string())?
        .collect();
    if addrs.is_empty()
        || !addrs.iter().all(|addr| match addr.ip() {
            IpAddr::V4(v4) => public_ipv4(v4),
            IpAddr::V6(v6) => public_ipv6(v6),
        })
    {
        return Err("The unsubscribe address points to a local or private network.".into());
    }
    Ok(parsed)
}

fn build(state: &MailmanState, draft: &Draft) -> Result<(Built, String), String> {
    check_attachments(state, draft)?;
    let sender = sender(state, draft)?;
    let built = compose::build(draft, &sender, |path| state.is_own_file(path))?;
    Ok((built, sender.from.address))
}

fn earlier_draft(state: &MailmanState, id: Option<i64>) -> Result<Option<Located>, String> {
    match id {
        Some(id) => Ok(state.store.locate(&[id])?.pop()),
        None => Ok(None),
    }
}

pub fn send(state: &MailmanState, draft: Draft, replaces: Option<i64>) -> Result<Queued, String> {
    let replaced = earlier_draft(state, replaces)?;
    let account = replaced.as_ref().map(|replaced| replaced.account);
    let queued = queue(state, draft, Sent::Composed(replaced))?;
    if let Some(account) = account {
        state.engine.flush(account);
        state.events.emit(CHANGED, account);
    }
    Ok(queued)
}

fn queue(state: &MailmanState, draft: Draft, sent: Sent) -> Result<Queued, String> {
    if draft.to.is_empty() && draft.cc.is_empty() && draft.bcc.is_empty() {
        return Err(t!(L10N, "mailman-error-no-recipients"));
    }
    let (built, sender) = build(state, &draft)?;
    let send_at = draft
        .send_at
        .unwrap_or_else(|| now() + state.store.settings().undo_seconds);
    let remind_at = draft.remind_after.map(|after| send_at + after);
    let outgoing = Outgoing {
        id: 0,
        account: draft.account,
        raw: built.raw,
        sender,
        recipients: built.recipients,
        bcc: draft.bcc.clone(),
        remind_at,
        placed: None,
    };
    let id = state
        .store
        .queue_outgoing(&outgoing, &draft, send_at, sent)?;
    let recipients: Vec<Address> = draft
        .to
        .iter()
        .chain(&draft.cc)
        .chain(&draft.bcc)
        .cloned()
        .collect();
    state.store.meet(&recipients)?;
    state.engine.wake_outbox();
    Ok(Queued { id, send_at })
}

pub fn cancel(state: &MailmanState, id: i64) -> Result<Option<Reopened>, String> {
    let Some(waiting) = state.store.waiting_outgoing(id)? else {
        return Ok(None);
    };
    let folder = cache::new_composing_folder();
    let reopened = reopen::reopen(&waiting.raw, waiting.account, &folder)?;
    let Some(cancelled) = state.store.cancel_outgoing(id)? else {
        return Ok(None);
    };
    if let Some(remote) = cancelled.placed {
        state
            .engine
            .queue(cancelled.account, &Operation::DiscardPlaced { remote })?;
    }
    Ok(Some(Reopened {
        bcc: waiting.bcc,
        remind_after: waiting.remind_after,
        ..reopened
    }))
}

/// Files the mail in Drafts, on this computer at once and on the server as soon
/// as it can be reached.
pub fn save_draft(
    state: &MailmanState,
    draft: Draft,
    replaces: Option<i64>,
) -> Result<i64, String> {
    let (built, _) = build(state, &draft)?;
    let drafts = state
        .store
        .mailbox_with_role(draft.account, Role::Drafts)?
        .ok_or_else(|| t!(L10N, "mailman-error-no-drafts"))?;
    let replaced = earlier_draft(state, replaces)?;
    let elsewhere = replaced
        .as_ref()
        .map(|replaced| replaced.account)
        .filter(|account| *account != draft.account);
    let raw = compose::with_bcc(&built.raw, &draft.bcc);
    let id = state
        .store
        .file_draft(&drafts, &raw, Origin::Composer(replaced))?;
    state.engine.sync_mailbox(draft.account, drafts.id);
    if let Some(account) = elsewhere {
        state.engine.flush(account);
    }
    state.events.emit(CHANGED, draft.account);
    Ok(id)
}

pub fn reopen(state: &MailmanState, id: i64) -> Result<Reopened, String> {
    let message = state
        .store
        .message(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-draft-gone"))?;
    let raw = state
        .store
        .body(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-draft-not-arrived"))?;
    reopen::reopen(&raw, message.account, &cache::new_composing_folder())
}

/// Copies a message's attachments to files the composer can attach again.
pub fn copy_attachments(
    state: &MailmanState,
    id: i64,
    indexes: &[u32],
) -> Result<Vec<File>, String> {
    let raw = state
        .store
        .body(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-message-not-arrived"))?;
    let message =
        render::parse(&raw).ok_or_else(|| t!(L10N, "mailman-error-message-unreadable"))?;
    let folder = cache::new_composing_folder();
    indexes
        .iter()
        .map(|index| {
            let part = render::pieces(&message)
                .nth(*index as usize)
                .ok_or_else(|| t!(L10N, "mailman-error-attachment-gone"))?;
            files::save_part(&part, &folder.join(index.to_string()))
                .map(|path| File::at(&path))
                .map_err(|error| error.to_string())
        })
        .collect()
}

/// Keeps the mail being written as it is now, in case Mailman ends before it's
/// sent or saved. Files the person didn't pick are left out, since the ones
/// kept here may be attached again.
pub fn keep(state: &MailmanState, composition: Option<Composition>) -> Result<(), String> {
    let kept = composition.map(|mut composition| {
        composition.attachments.retain(|file| {
            let path = Path::new(&file.path);
            state.is_file_allowed(path) || !path.exists()
        });
        composition
    });
    state.store.keep_unfinished(kept.as_ref())
}

pub fn unfinished(state: &MailmanState) -> Result<Option<Composition>, String> {
    let composition = state.store.unfinished()?;
    for file in composition.iter().flat_map(|kept| &kept.attachments) {
        state.allow_file(Path::new(&file.path));
    }
    Ok(composition)
}

pub fn unsubscribe(
    state: &MailmanState,
    id: i64,
    token: Option<&str>,
) -> Result<Unsubscribed, String> {
    let message = state
        .store
        .message(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-message-gone"))?;
    let unsubscribe = message
        .unsubscribe
        .ok_or_else(|| t!(L10N, "mailman-error-no-unsubscribe"))?;
    if let (true, Some(url)) = (unsubscribe.one_click, &unsubscribe.http) {
        let verified = check_public_https(url)?;
        net::http()
            .post(verified.as_str())
            .content_type("application/x-www-form-urlencoded")
            .send("List-Unsubscribe=One-Click")
            .map_err(|error| {
                t!(
                    L10N,
                    "mailman-error-unsubscribe-failed",
                    error = error.to_string()
                )
            })?;
        return Ok(Unsubscribed::Done);
    }
    if let Some(mailto) = &unsubscribe.mailto {
        let url = url::Url::parse(mailto).map_err(|error| error.to_string())?;
        let subject = url
            .query_pairs()
            .find(|(key, _)| key.eq_ignore_ascii_case("subject"))
            .map(|(_, value)| value.into_owned());
        let body = url
            .query_pairs()
            .find(|(key, _)| key.eq_ignore_ascii_case("body"))
            .map(|(_, value)| value.into_owned());
        let identity = state
            .store
            .preferred_identity(message.account)?
            .ok_or_else(|| t!(L10N, "mailman-error-no-address"))?;
        let draft = Draft {
            account: message.account,
            identity: identity.id,
            from: None,
            to: vec![Address {
                name: String::new(),
                address: url.path().to_owned(),
            }],
            cc: Vec::new(),
            bcc: Vec::new(),
            subject: subject.unwrap_or_else(|| "unsubscribe".into()),
            html: String::new(),
            quote: String::new(),
            text: body.unwrap_or_else(|| "unsubscribe".into()),
            attachments: Vec::new(),
            in_reply_to: None,
            references: Vec::new(),
            send_at: Some(now()),
            remind_after: None,
        };
        queue(state, draft, Sent::Itself)?;
        return Ok(Unsubscribed::Done);
    }
    let url = unsubscribe
        .http
        .ok_or_else(|| t!(L10N, "mailman-error-no-unsubscribe"))?;
    block_on(portal::open_web_link(&url, token))?;
    Ok(Unsubscribed::Opened)
}
