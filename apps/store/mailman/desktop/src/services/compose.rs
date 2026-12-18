use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, ToSocketAddrs};
use std::path::Path;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use luft_app::{block_on, portal};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;
use crate::mail::compose::{self, Draft, Sender};
use crate::mail::envelope::{Address, Recipients};
use crate::mail::{render, sanitize};
use crate::protocols::net;
use crate::state::MailmanState;
use crate::store::{Identity, Outgoing, Role, now};
use crate::sync::{Operation, Target};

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

#[derive(Serialize, Type)]
pub struct ReopenedDraft {
    account: i64,
    from: String,
    recipients: Recipients,
    subject: String,
    html: String,
    text: String,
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

pub fn send(state: &MailmanState, draft: Draft) -> Result<Queued, String> {
    if draft.to.is_empty() && draft.cc.is_empty() && draft.bcc.is_empty() {
        return Err(t!(L10N, "mailman-error-no-recipients"));
    }
    check_attachments(state, &draft)?;
    let sender = sender(state, &draft)?;
    let built = compose::build(&draft, &sender)?;
    let send_at = draft
        .send_at
        .unwrap_or_else(|| now() + state.store.settings().undo_seconds);
    let remind_at = draft.remind_after.map(|after| send_at + after);
    let outgoing = Outgoing {
        id: 0,
        account: draft.account,
        raw: built.raw,
        sender: sender.from.address,
        recipients: built.recipients,
        remind_at,
        placed: None,
    };
    let id = state.store.queue_outgoing(&outgoing, &draft, send_at)?;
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

pub fn cancel(state: &MailmanState, id: i64) -> Result<Option<Draft>, String> {
    let Some(cancelled) = state.store.cancel_outgoing(id)? else {
        return Ok(None);
    };
    if let Some(remote) = cancelled.placed {
        state
            .engine
            .queue(cancelled.account, &Operation::DiscardPlaced { remote })?;
    }
    Ok(Some(cancelled.draft))
}

pub fn save_draft(state: &MailmanState, draft: Draft, replaces: Option<i64>) -> Result<(), String> {
    check_attachments(state, &draft)?;
    let built = compose::build(&draft, &sender(state, &draft)?)?;
    let drafts = state
        .store
        .mailbox_with_role(draft.account, Role::Drafts)?
        .ok_or_else(|| t!(L10N, "mailman-error-no-drafts"))?;
    state.engine.queue(
        draft.account,
        &Operation::Append {
            mailbox: drafts.id,
            raw: STANDARD.encode(&built.raw),
            draft: true,
        },
    )?;
    if let Some(previous) = replaces.and_then(|id| state.store.locate(&[id]).ok()?.pop()) {
        state.store.forget(&[previous.id])?;
        state.engine.queue(
            previous.account,
            &Operation::Destroy {
                mailbox: previous.mailbox,
                messages: vec![Target {
                    id: previous.id,
                    remote: previous.remote,
                }],
            },
        )?;
    }
    state.engine.sync_mailbox(draft.account, drafts.id);
    Ok(())
}

pub fn reopen(state: &MailmanState, id: i64) -> Result<ReopenedDraft, String> {
    let message = state
        .store
        .message(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-draft-gone"))?;
    let raw = state
        .store
        .body(id)?
        .ok_or_else(|| t!(L10N, "mailman-error-draft-not-arrived"))?;
    let parsed = render::parse(&raw).ok_or_else(|| t!(L10N, "mailman-error-draft-unreadable"))?;
    let html = parsed
        .body_html(0)
        .map(|html| sanitize::clean_editor(&html))
        .unwrap_or_default();
    let text = parsed
        .body_text(0)
        .map(|text| text.into_owned())
        .unwrap_or_default();
    Ok(ReopenedDraft {
        account: message.account,
        from: message.sender,
        recipients: message.recipients,
        subject: message.subject,
        html,
        text,
    })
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
            text: body.unwrap_or_else(|| "unsubscribe".into()),
            attachments: Vec::new(),
            in_reply_to: None,
            references: Vec::new(),
            send_at: Some(now()),
            remind_after: None,
        };
        send(state, draft)?;
        return Ok(Unsubscribed::Done);
    }
    let url = unsubscribe
        .http
        .ok_or_else(|| t!(L10N, "mailman-error-no-unsubscribe"))?;
    block_on(portal::open_web_link(&url, token))?;
    Ok(Unsubscribed::Opened)
}
