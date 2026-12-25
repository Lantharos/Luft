mod identities;
mod mail;
pub mod push;
mod submit;

use std::collections::HashMap;
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use luft_i18n::t;
use serde_json::{Map, Value, json};

use super::ops::{self, Operation};
use super::remote::{Context, Remote};
use crate::accounts::{Login, SignInError};
use crate::l10n::L10N;
use crate::protocols::Failure;
use crate::protocols::jmap::{CORE, Client, MAIL};
use crate::store::{Delivery, Flag, Mailbox, Outgoing, RemoteFolder, Role};
use mail::Changes;

const STATE_LIFETIME: Duration = Duration::from_secs(5);

pub struct JmapRemote {
    client: Client,
    state: Option<(String, Instant)>,
    changes: HashMap<String, Option<Changes>>,
}

fn role(role: Option<&str>) -> Option<Role> {
    Role::parse(role?)
}

fn refused(failure: &Value) -> Failure {
    Failure::Refused(
        failure["description"]
            .as_str()
            .map_or_else(|| t!(L10N, "mailman-error-change-refused"), str::to_owned),
    )
}

impl JmapRemote {
    pub fn connect(session: &str, login: &Login) -> Result<Self, SignInError> {
        Ok(Self {
            client: Client::connect(session, login)?,
            state: None,
            changes: HashMap::new(),
        })
    }

    fn current_state(&mut self) -> Result<String, String> {
        if let Some((state, at)) = &self.state
            && at.elapsed() < STATE_LIFETIME
        {
            return Ok(state.clone());
        }
        let responses = self.client.call(
            &[CORE, MAIL],
            vec![(
                "Email/get",
                json!({ "accountId": self.client.account, "ids": [] }),
            )],
        )?;
        let state = responses[0]["state"]
            .as_str()
            .ok_or_else(|| t!(L10N, "mailman-error-no-changes"))?
            .to_owned();
        self.remember(state.clone());
        Ok(state)
    }

    fn remember(&mut self, state: String) {
        if self.state.as_ref().is_none_or(|(known, _)| *known != state) {
            self.changes.clear();
        }
        self.state = Some((state, Instant::now()));
    }

    fn set_email(&self, update: Map<String, Value>) -> Result<(), Failure> {
        let responses = self.client.call(
            &[CORE, MAIL],
            vec![(
                "Email/set",
                json!({ "accountId": self.client.account, "update": update }),
            )],
        )?;
        match responses[0]["notUpdated"]
            .as_object()
            .and_then(|failed| failed.values().next())
        {
            Some(failure) => Err(refused(failure)),
            None => Ok(()),
        }
    }

    fn import(&self, raw: &[u8], mailbox: &str, keywords: Value) -> Result<String, Failure> {
        let blob = self.client.upload(raw)?;
        let responses = self.client.call(
            &[CORE, MAIL],
            vec![("Email/import", json!({ "accountId": self.client.account, "emails": { "new": { "blobId": blob, "mailboxIds": { mailbox: true }, "keywords": keywords } } }))],
        )?;
        responses[0]["created"]["new"]["id"]
            .as_str()
            .or(responses[0]["notCreated"]["new"]["existingId"].as_str())
            .map(str::to_owned)
            .ok_or_else(|| Failure::Refused(t!(L10N, "mailman-error-message-not-kept")))
    }

    fn mailboxes(&self) -> Result<Vec<Value>, Failure> {
        self.client.call(
            &[CORE, MAIL],
            vec![
                ("Mailbox/get", json!({ "accountId": self.client.account, "properties": ["id", "name", "parentId", "role"] })),
                ("Email/get", json!({ "accountId": self.client.account, "ids": [] })),
            ],
        )
    }

    fn destroy(&self, ids: &[String]) -> Result<(), Failure> {
        let responses = self.client.call(
            &[CORE, MAIL],
            vec![(
                "Email/set",
                json!({ "accountId": self.client.account, "destroy": ids }),
            )],
        )?;
        match responses[0]["notDestroyed"].as_object().and_then(|failed| {
            failed
                .values()
                .find(|failure| failure["type"] != "notFound")
        }) {
            Some(failure) => Err(refused(failure)),
            None => Ok(()),
        }
    }
}

impl Remote for JmapRemote {
    fn folders(&mut self, context: &Context) -> Result<Vec<Mailbox>, String> {
        let mut responses = self.mailboxes()?;
        let has_archive = responses[0]["list"]
            .as_array()
            .into_iter()
            .flatten()
            .any(|mailbox| matches!(mailbox["role"].as_str(), Some("archive" | "all")));
        if !has_archive {
            self.client.call(
                &[CORE, MAIL],
                vec![("Mailbox/set", json!({ "accountId": self.client.account, "create": { "archive": { "name": "Archive", "role": "archive" } } }))],
            )?;
            responses = self.mailboxes()?;
        }
        if let Some(state) = responses[1]["state"].as_str() {
            self.remember(state.to_owned());
        }
        let list = responses[0]["list"].as_array().cloned().unwrap_or_default();
        let by_id: HashMap<&str, &Value> = list
            .iter()
            .filter_map(|mailbox| Some((mailbox["id"].as_str()?, mailbox)))
            .collect();
        let path = |mailbox: &Value| {
            let mut names = vec![mailbox["name"].as_str().unwrap_or_default().to_owned()];
            let mut parent = mailbox["parentId"].as_str();
            while let Some(found) = parent.and_then(|id| by_id.get(id)) {
                names.insert(0, found["name"].as_str().unwrap_or_default().to_owned());
                parent = found["parentId"].as_str();
            }
            names.join("/")
        };
        let folders: Vec<RemoteFolder> = list
            .iter()
            .filter_map(|mailbox| {
                let role = role(mailbox["role"].as_str());
                Some(RemoteFolder {
                    remote: mailbox["id"].as_str()?.to_owned(),
                    name: if role == Some(Role::Inbox) {
                        "Inbox".into()
                    } else {
                        path(mailbox)
                    },
                    role,
                    selectable: true,
                })
            })
            .collect();
        context
            .store
            .replace_mailboxes(context.account.id, &folders)
    }

    fn sync(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String> {
        let current = self.current_state()?;
        if mailbox.state.as_deref() == Some(current.as_str()) {
            return Ok(());
        }
        let inserted = self.sync_mailbox(context, mailbox, &current)?;
        (context.arrived)(mailbox, &inserted);
        Ok(())
    }

    fn backfill(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String> {
        self.backfill_mailbox(context, mailbox)
    }

    fn identities(&mut self, context: &Context) -> Result<bool, String> {
        self.load_identities(context)
    }

    fn bodies(
        &mut self,
        _mailbox: &Mailbox,
        wanted: &[(i64, String)],
    ) -> Result<Vec<(i64, Vec<u8>)>, String> {
        self.fetch_bodies(wanted)
    }

    fn apply(&mut self, context: &Context, operation: &Operation) -> Result<(), Failure> {
        self.state = None;
        self.changes.clear();
        match operation {
            Operation::Flag {
                mailbox,
                messages,
                flag,
                value,
            } => {
                let keyword = match flag {
                    Flag::Seen => "$seen",
                    Flag::Flagged => "$flagged",
                    Flag::Answered => "$answered",
                };
                let patch = if *value {
                    Value::Bool(true)
                } else {
                    Value::Null
                };
                let targets = ops::resolve(context.store, *mailbox, messages)?;
                self.set_email(
                    targets
                        .iter()
                        .map(|target| {
                            (
                                target.remote.clone(),
                                json!({ format!("keywords/{keyword}"): patch }),
                            )
                        })
                        .collect(),
                )
            }
            Operation::Move { from, to, messages } => {
                let source = ops::folder(context.store, *from)?;
                let target = ops::folder(context.store, *to)?;
                let messages = ops::resolve(context.store, *from, messages)?;
                let update = messages
                    .iter()
                    .map(|moved| (moved.remote.clone(), json!({ format!("mailboxIds/{source}"): null, format!("mailboxIds/{target}"): true })))
                    .collect();
                self.set_email(update)?;
                for moved in &messages {
                    context
                        .store
                        .settle_remote(moved.id, *to, Some(&moved.remote))?;
                }
                Ok(())
            }
            Operation::Destroy { mailbox, messages } => {
                let remotes: Vec<String> = ops::resolve(context.store, *mailbox, messages)?
                    .into_iter()
                    .map(|target| target.remote)
                    .collect();
                self.destroy(&remotes)
            }
            Operation::Append { mailbox, raw } => {
                let target = ops::folder(context.store, *mailbox)?;
                let raw = STANDARD.decode(raw).map_err(|error| error.to_string())?;
                self.import(&raw, &target, json!({ "$seen": true }))
                    .map(drop)
            }
            Operation::Draft { mailbox, message } => {
                let Some(raw) = context.store.unsaved_draft(*message)? else {
                    return Ok(());
                };
                let target = ops::folder(context.store, *mailbox)?;
                let remote =
                    self.import(&raw, &target, json!({ "$seen": true, "$draft": true }))?;
                Ok(context
                    .store
                    .settle_remote(*message, *mailbox, Some(&remote))?)
            }
            Operation::Identity { id, remote } => {
                self.push_identity(context, *id, remote.as_deref())
            }
            Operation::DiscardPlaced { remote } => self.destroy(std::slice::from_ref(remote)),
        }
    }

    fn send(&mut self, context: &Context, outgoing: &Outgoing) -> Result<Delivery, String> {
        self.submit(context, outgoing)
    }

    fn saves_sent_itself(&self) -> bool {
        true
    }
}
