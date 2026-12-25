use std::collections::{HashMap, HashSet};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use luft_i18n::t;

mod gmail;
pub mod idle;
mod moves;

use super::ops::{self, Operation};
use super::remote::{Context, Remote};
use crate::accounts::{Account, Login, Provider, SignInError};
use crate::l10n::L10N;
use crate::mail::envelope;
use crate::protocols::Failure;
use crate::protocols::imap::{Client, Header, Selected, uid_set};
use crate::protocols::net::Server;
use crate::protocols::smtp;
use crate::store::{
    Delivery, Flags, Inserted, Mailbox, NewMessage, Outgoing, RemoteFolder, Role, now,
};

const WINDOW: usize = 2000;
const HEADER_BATCH: usize = 200;
const SAVES_SENT_ITSELF: [&str; 4] = [
    "gmail.com",
    "googlemail.com",
    "office365.com",
    "outlook.com",
];

pub struct ImapRemote {
    client: Client,
    qresync: bool,
    selected: Option<String>,
    smtp: Server,
    login: Login,
}

fn uids(context: &Context, mailbox: i64, messages: &[ops::Target]) -> Result<Vec<u32>, String> {
    Ok(ops::resolve(context.store, mailbox, messages)?
        .iter()
        .filter_map(|target| target.remote.parse().ok())
        .collect())
}

impl ImapRemote {
    pub fn connect(imap: &Server, smtp: &Server, login: Login) -> Result<Self, SignInError> {
        let mut client = Client::connect(imap)?;
        client.login(&login)?;
        let qresync = client.enable_sync_extensions()?;
        Ok(Self {
            client,
            qresync,
            selected: None,
            smtp: smtp.clone(),
            login,
        })
    }

    fn select(&mut self, path: &str) -> Result<(), Failure> {
        if self.selected.as_deref() != Some(path) {
            self.client.select(path, None, false)?;
            self.selected = Some(path.to_owned());
        }
        Ok(())
    }

    fn insert(
        &mut self,
        context: &Context,
        mailbox: &Mailbox,
        uids: &[u32],
    ) -> Result<Vec<Inserted>, String> {
        let departing: HashSet<u32> = context
            .store
            .departed(mailbox.id)?
            .iter()
            .filter_map(|remote| remote.parse().ok())
            .collect();
        let arriving: Vec<u32> = uids
            .iter()
            .copied()
            .filter(|uid| !departing.contains(uid))
            .collect();
        let mut inserted = Vec::new();
        for batch in arriving.chunks(HEADER_BATCH) {
            let headers = self.client.fetch_headers(&uid_set(batch))?;
            let messages: Vec<NewMessage> = headers.into_iter().map(new_message).collect();
            inserted.extend(context.store.insert_messages(
                mailbox,
                context.account.added,
                &messages,
            )?);
            (context.changed)();
        }
        Ok(inserted)
    }

    fn floor(&self, context: &Context, mailbox: &Mailbox) -> Result<Option<u32>, String> {
        Ok(match mailbox.backfill.as_deref() {
            None => None,
            Some("") => context
                .store
                .lowest_remote(mailbox.id)?
                .map(|lowest| lowest as u32),
            Some(floor) => floor.parse().ok(),
        })
    }

    fn newest(
        context: &Context,
        mailbox: &Mailbox,
        mut uids: Vec<u32>,
    ) -> Result<Vec<u32>, String> {
        uids.sort_unstable_by(|a, b| b.cmp(a));
        if uids.len() > WINDOW {
            uids.truncate(WINDOW);
            let floor = uids[WINDOW - 1].to_string();
            context.store.set_backfill(mailbox.id, Some(&floor))?;
        }
        Ok(uids)
    }

    fn arrivals(
        &mut self,
        context: &Context,
        mailbox: &Mailbox,
        selected: &Selected,
    ) -> Result<Vec<Inserted>, String> {
        let Some(highest) = context.store.highest_remote(mailbox.id)? else {
            return Ok(Vec::new());
        };
        let highest = highest as u32;
        if selected.uidnext <= highest + 1 {
            return Ok(Vec::new());
        }
        let fresh = self
            .client
            .search_uids(&format!("UID {}:*", highest + 1))?
            .into_iter()
            .filter(|uid| *uid > highest)
            .collect();
        let fresh = Self::newest(context, mailbox, fresh)?;
        self.insert(context, mailbox, &fresh)
    }

    fn reconcile(
        &mut self,
        context: &Context,
        mailbox: &Mailbox,
        selected: &Selected,
        resumed: bool,
    ) -> Result<Vec<u32>, String> {
        let local: HashSet<u32> = context
            .store
            .remotes(mailbox.id)?
            .iter()
            .filter_map(|remote| remote.parse().ok())
            .collect();
        let highest = local.iter().copied().max().unwrap_or(0);
        if resumed {
            let gone: Vec<String> = selected
                .vanished
                .iter()
                .filter(|uid| local.contains(uid))
                .map(u32::to_string)
                .collect();
            context.store.remove_remotes(mailbox.id, &gone)?;
            settle_departures(context, mailbox, |uid| selected.vanished.contains(&uid))?;
            let changes: Vec<(String, Flags)> = selected
                .changed
                .iter()
                .map(|change| (change.uid.to_string(), Flags::from_imap(&change.flags)))
                .collect();
            context.store.update_flags(mailbox.id, &changes)?;
            let mut wanted: HashSet<u32> = selected
                .changed
                .iter()
                .map(|change| change.uid)
                .filter(|uid| !local.contains(uid))
                .collect();
            if selected.uidnext > highest + 1 {
                let newer = self.client.search_uids(&format!("UID {}:*", highest + 1))?;
                wanted.extend(newer.into_iter().filter(|uid| *uid > highest));
            }
            return Ok(wanted.into_iter().collect());
        }
        let server: HashSet<u32> = if selected.exists > 0 {
            self.client.search_uids("ALL")?.into_iter().collect()
        } else {
            HashSet::new()
        };
        let gone: Vec<String> = local.difference(&server).map(u32::to_string).collect();
        context.store.remove_remotes(mailbox.id, &gone)?;
        settle_departures(context, mailbox, |uid| !server.contains(&uid))?;
        let kept: Vec<u32> = local.intersection(&server).copied().collect();
        if !kept.is_empty() {
            let changed_since = mailbox
                .modseq
                .filter(|_| self.client.has("CONDSTORE"))
                .map(|modseq| modseq as u64);
            let flags = self.client.fetch_flags(&uid_set(&kept), changed_since)?;
            let changes: Vec<(String, Flags)> = flags
                .iter()
                .map(|change| (change.uid.to_string(), Flags::from_imap(&change.flags)))
                .collect();
            context.store.update_flags(mailbox.id, &changes)?;
        }
        Ok(server.difference(&local).copied().collect())
    }
}

fn settle_departures(
    context: &Context,
    mailbox: &Mailbox,
    gone: impl Fn(u32) -> bool,
) -> Result<(), String> {
    let settled: Vec<String> = context
        .store
        .departed(mailbox.id)?
        .into_iter()
        .filter(|remote| remote.parse().is_ok_and(&gone))
        .collect();
    context.store.settle_departures(mailbox.id, &settled)
}

fn new_message(header: Header) -> NewMessage {
    NewMessage {
        remote: header.uid.to_string(),
        envelope: envelope::parse(&header.raw),
        flags: Flags::from_imap(&header.flags),
        size: header.size as i64,
        received: header.arrived.unwrap_or_else(now),
    }
}

impl Remote for ImapRemote {
    fn folders(&mut self, context: &Context) -> Result<Vec<Mailbox>, String> {
        let mut remote = self.client.mailboxes()?;
        if !remote
            .iter()
            .any(|mailbox| matches!(mailbox.role, Some(Role::Archive | Role::All)))
        {
            self.client.create_archive()?;
            remote = self.client.mailboxes()?;
        }
        let folders: Vec<RemoteFolder> = remote
            .into_iter()
            .map(|remote| RemoteFolder {
                remote: remote.path,
                name: remote.name,
                role: remote.role,
                selectable: remote.selectable,
            })
            .collect();
        context
            .store
            .replace_mailboxes(context.account.id, &folders)
    }

    fn sync(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String> {
        let known = mailbox
            .validity
            .zip(mailbox.modseq)
            .map(|(validity, modseq)| (validity as u32, modseq as u64));
        let selected = self.client.select(&mailbox.remote, known, self.qresync)?;
        self.selected = Some(mailbox.remote.clone());
        let valid = mailbox
            .validity
            .is_none_or(|validity| validity as u32 == selected.uidvalidity);
        if valid {
            let fresh = self.arrivals(context, mailbox, &selected)?;
            (context.arrived)(mailbox, &fresh);
        } else {
            context.store.clear_mailbox(mailbox.id)?;
        }
        let resumed = valid && known.is_some() && self.qresync;
        let mut wanted = self.reconcile(context, mailbox, &selected, resumed)?;
        (context.changed)();
        if valid && let Some(floor) = self.floor(context, mailbox)? {
            wanted.retain(|uid| *uid > floor);
        }
        let wanted = Self::newest(context, mailbox, wanted)?;
        let inserted = self.insert(context, mailbox, &wanted)?;
        (context.arrived)(mailbox, &inserted);
        context.store.save_mailbox_state(
            mailbox.id,
            Some(selected.uidvalidity as i64),
            selected.highest_modseq.map(|modseq| modseq as i64),
            None,
        )
    }

    fn identities(&mut self, context: &Context) -> Result<bool, String> {
        match (&context.account.config.oauth, &self.login) {
            (Some(Provider::Google), Login::Bearer { token, .. }) => {
                let found = gmail::send_as(context.account.id, token)?;
                context
                    .store
                    .merge_identities(context.account.id, &found, false)
            }
            _ => Ok(false),
        }
    }

    fn backfill(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String> {
        let floor = self.floor(context, mailbox)?.unwrap_or(0);
        let local: HashSet<u32> = context
            .store
            .remotes(mailbox.id)?
            .iter()
            .filter_map(|remote| remote.parse().ok())
            .filter(|uid| *uid < floor)
            .collect();
        let older = if floor > 1 {
            self.select(&mailbox.remote)?;
            self.client.search_uids(&format!("UID 1:{}", floor - 1))?
        } else {
            Vec::new()
        };
        let mut missing: Vec<u32> = older
            .into_iter()
            .filter(|uid| *uid < floor && !local.contains(uid))
            .collect();
        missing.sort_unstable_by(|a, b| b.cmp(a));
        let done = missing.len() <= WINDOW;
        missing.truncate(WINDOW);
        self.insert(context, mailbox, &missing)?;
        let next = missing.last().filter(|_| !done).map(u32::to_string);
        context.store.set_backfill(mailbox.id, next.as_deref())
    }

    fn bodies(
        &mut self,
        mailbox: &Mailbox,
        wanted: &[(i64, String)],
    ) -> Result<Vec<(i64, Vec<u8>)>, String> {
        self.select(&mailbox.remote)?;
        let ids: HashMap<u32, i64> = wanted
            .iter()
            .filter_map(|(id, remote)| Some((remote.parse().ok()?, *id)))
            .collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let keys: Vec<u32> = ids.keys().copied().collect();
        Ok(self
            .client
            .fetch_bodies(&uid_set(&keys))?
            .into_iter()
            .filter_map(|(uid, raw)| Some((*ids.get(&uid)?, raw)))
            .collect())
    }

    fn apply(&mut self, context: &Context, operation: &Operation) -> Result<(), Failure> {
        match operation {
            Operation::Flag {
                mailbox,
                messages,
                flag,
                value,
            } => {
                let uids = uids(context, *mailbox, messages)?;
                if uids.is_empty() {
                    return Ok(());
                }
                let path = ops::folder(context.store, *mailbox)?;
                self.select(&path)?;
                let name = match flag {
                    crate::store::Flag::Seen => "\\Seen",
                    crate::store::Flag::Flagged => "\\Flagged",
                    crate::store::Flag::Answered => "\\Answered",
                };
                self.client.store_flag(&uids, name, *value)
            }
            Operation::Move { from, to, messages } => {
                let source = ops::folder(context.store, *from)?;
                let target = ops::folder(context.store, *to)?;
                let messages = ops::resolve(context.store, *from, messages)?;
                let pairs: Vec<(i64, u32)> = messages
                    .iter()
                    .filter_map(|moved| Some((moved.id, moved.remote.parse().ok()?)))
                    .collect();
                if pairs.is_empty() {
                    return Ok(());
                }
                let uids: Vec<u32> = pairs.iter().map(|(_, uid)| *uid).collect();
                let copied = self.move_messages(&source, &target, &uids)?;
                for (id, uid) in pairs {
                    let settled = copied.get(&uid).map(u32::to_string);
                    context.store.settle_remote(id, *to, settled.as_deref())?;
                }
                Ok(())
            }
            Operation::Destroy { mailbox, messages } => {
                let uids = uids(context, *mailbox, messages)?;
                if uids.is_empty() {
                    return Ok(());
                }
                let path = ops::folder(context.store, *mailbox)?;
                self.select(&path)?;
                self.client.expunge(&uids)
            }
            Operation::Append { mailbox, raw } => {
                let path = ops::folder(context.store, *mailbox)?;
                let raw = STANDARD.decode(raw).map_err(|error| error.to_string())?;
                self.client.append(&path, "\\Seen", &raw).map(drop)
            }
            Operation::Draft { mailbox, message } => {
                let Some(raw) = context.store.unsaved_draft(*message)? else {
                    return Ok(());
                };
                let path = ops::folder(context.store, *mailbox)?;
                let remote = self.append_draft(&path, &raw)?.map(|uid| uid.to_string());
                Ok(context
                    .store
                    .settle_remote(*message, *mailbox, remote.as_deref())?)
            }
            Operation::Identity { .. } | Operation::DiscardPlaced { .. } => Ok(()),
        }
    }

    fn send(&mut self, _: &Context, outgoing: &Outgoing) -> Result<Delivery, String> {
        smtp::send(&self.smtp, &self.login, outgoing)
    }

    fn saves_sent_itself(&self) -> bool {
        SAVES_SENT_ITSELF
            .iter()
            .any(|host| self.smtp.host.ends_with(host))
    }
}

pub fn connect(account: &Account, login: Login) -> Result<ImapRemote, SignInError> {
    match &account.config.protocol {
        crate::accounts::Protocol::Imap { imap, smtp } => ImapRemote::connect(imap, smtp, login),
        crate::accounts::Protocol::Jmap { .. } => Err(t!(L10N, "mailman-error-not-imap").into()),
    }
}
