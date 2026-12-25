use rusqlite::{OptionalExtension, Transaction, params};

use super::departures::depart;
use super::{index, messages};
use crate::mail::{envelope, render};
use crate::store::{Flags, Located, Mailbox, NewMessage, Store, now, queue, unfinished};
use crate::sync::{Operation, Target};

/// Where a draft comes from, which lets go of it once it's filed. The composer
/// may have been working on an earlier draft, which the new one replaces.
pub enum Origin {
    Composer(Option<Located>),
    Outbox(i64),
}

pub(in crate::store) fn replace(
    transaction: &Transaction,
    replaced: Located,
) -> rusqlite::Result<()> {
    depart(transaction, replaced.id, None)?;
    transaction.execute("DELETE FROM messages WHERE id = ?1", [replaced.id])?;
    queue::push(
        transaction,
        replaced.account,
        &Operation::Destroy {
            mailbox: replaced.mailbox,
            messages: vec![Target {
                id: replaced.id,
                remote: replaced.remote,
            }],
        },
    )
}

/// Forgets a folder the server no longer has. Drafts in it that the server
/// never got go to its Drafts folder, or stay here until it has one again.
pub(in crate::store) fn forget_folder(
    transaction: &Transaction,
    account: i64,
    gone: i64,
) -> rusqlite::Result<()> {
    const UNSAVED: &str =
        "account = ?1 AND operation ->> 'kind' = 'draft' AND operation ->> 'mailbox' = ?2";
    let waiting: bool = transaction.query_row(
        &format!("SELECT EXISTS (SELECT 1 FROM operations WHERE {UNSAVED})"),
        params![account, gone],
        |row| row.get(0),
    )?;
    if waiting {
        let drafts: Option<i64> = transaction
            .query_row(
                "SELECT id FROM mailboxes WHERE account = ?1 AND role = 'drafts' AND id != ?2 ORDER BY id LIMIT 1",
                params![account, gone],
                |row| row.get(0),
            )
            .optional()?;
        let Some(drafts) = drafts else {
            transaction.execute("UPDATE mailboxes SET selectable = 0 WHERE id = ?1", [gone])?;
            return Ok(());
        };
        transaction.execute(
            &format!(
                "UPDATE messages SET mailbox = ?3 WHERE mailbox = ?2 AND remote LIKE '~%'
                 AND id IN (SELECT operation ->> 'message' FROM operations WHERE {UNSAVED})"
            ),
            params![account, gone, drafts],
        )?;
        transaction.execute(
            &format!("UPDATE operations SET operation = json_set(operation, '$.mailbox', ?3) WHERE {UNSAVED}"),
            params![account, gone, drafts],
        )?;
    }
    transaction
        .execute("DELETE FROM mailboxes WHERE id = ?1", [gone])
        .map(drop)
}

impl Store {
    /// Files a draft on this computer and queues its copy on the server.
    pub fn file_draft(&self, drafts: &Mailbox, raw: &[u8], origin: Origin) -> Result<i64, String> {
        let indexed = render::index(raw);
        let message = NewMessage {
            remote: "~".into(),
            envelope: envelope::parse(raw),
            flags: Flags {
                seen: true,
                draft: true,
                ..Flags::default()
            },
            size: raw.len() as i64,
            received: now(),
        };
        self.writing(|connection| {
            let transaction = connection.transaction()?;
            let id = messages::file(&transaction, drafts, &message)?;
            transaction.execute(
                "UPDATE messages SET remote = '~' || id, snippet = ?2 WHERE id = ?1",
                params![id, indexed.snippet],
            )?;
            transaction.execute(
                "INSERT INTO bodies (message, raw) VALUES (?1, ?2)",
                params![id, raw],
            )?;
            index::add_bodies(&transaction, &[(id, &indexed.text)])?;
            queue::push(
                &transaction,
                drafts.account,
                &Operation::Draft {
                    mailbox: drafts.id,
                    message: id,
                },
            )?;
            match origin {
                Origin::Composer(replaced) => {
                    unfinished::clear(&transaction)?;
                    if let Some(replaced) = replaced {
                        replace(&transaction, replaced)?;
                    }
                }
                Origin::Outbox(outgoing) => {
                    transaction.execute("DELETE FROM outbox WHERE id = ?1", [outgoing])?;
                }
            }
            transaction.commit()?;
            Ok(id)
        })
    }

    /// A filed draft the server doesn't have yet. None once it's uploaded,
    /// replaced or deleted.
    pub fn unsaved_draft(&self, id: i64) -> Result<Option<Vec<u8>>, String> {
        self.reading(|connection| {
            connection
                .query_row(
                    "SELECT b.raw FROM messages m JOIN bodies b ON b.message = m.id WHERE m.id = ?1 AND m.remote LIKE '~%'",
                    [id],
                    |row| row.get(0),
                )
                .optional()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::fixture::Account;
    use crate::store::{RemoteFolder, Role};
    use crate::sync::ops;

    const RAW: &[u8] = b"Subject: Harbour photos\r\n\r\nSee you there.\r\n";

    fn queued(account: &Account) -> Vec<Operation> {
        let queued = account.store.queued(account.id).unwrap();
        queued
            .iter()
            .map(|item| serde_json::from_str(&item.operation).unwrap())
            .collect()
    }

    #[test]
    fn a_draft_replaced_while_it_uploads_leaves_nothing_behind_on_the_server() {
        let account = Account::new();
        let (store, drafts) = (&account.store, &account.drafts);
        let file = |origin| store.file_draft(drafts, RAW, origin).unwrap();
        let first = file(Origin::Composer(None));
        assert_eq!(store.unsaved_draft(first).unwrap().as_deref(), Some(RAW));

        let replaced = store.locate(&[first]).unwrap().pop();
        let second = file(Origin::Composer(replaced));
        store.settle_remote(first, drafts.id, Some("12")).unwrap();

        assert!(account.sync(drafts, "12").is_empty());
        assert!(store.unsaved_draft(first).unwrap().is_none());
        assert!(store.unsaved_draft(second).unwrap().is_some());
        let Some(Operation::Destroy { mailbox, messages }) = queued(&account).pop() else {
            panic!("the first draft was never deleted");
        };
        let destroyed = ops::resolve(store, mailbox, &messages).unwrap();
        assert_eq!(destroyed[0].remote, "12");
    }

    #[test]
    fn drafts_the_server_never_got_outlive_their_folder() {
        let account = Account::new();
        let (store, drafts) = (&account.store, &account.drafts);
        let draft = store
            .file_draft(drafts, RAW, Origin::Composer(None))
            .unwrap();
        let folders = |remote: &str| {
            [RemoteFolder {
                remote: remote.into(),
                name: remote.into(),
                role: remote.ends_with("Drafts").then_some(Role::Drafts),
                selectable: true,
            }]
        };
        let uploads_to = || match queued(&account)[..] {
            [Operation::Draft { mailbox, message }] if message == draft => mailbox,
            _ => panic!("the draft isn't waiting for the server"),
        };

        store
            .replace_mailboxes(account.id, &folders("Inbox"))
            .unwrap();
        assert!(store.unsaved_draft(draft).unwrap().is_some());
        assert_eq!(uploads_to(), drafts.id);

        let found = store
            .replace_mailboxes(account.id, &folders("Entwürfe/Drafts"))
            .unwrap();
        assert_eq!(found.len(), 1);
        assert!(store.unsaved_draft(draft).unwrap().is_some());
        assert_eq!(uploads_to(), found[0].id);
    }

    #[test]
    fn drafts_the_server_never_got_outlive_a_folder_that_starts_over() {
        let account = Account::new();
        let (store, drafts) = (&account.store, &account.drafts);
        let draft = store
            .file_draft(drafts, RAW, Origin::Composer(None))
            .unwrap();
        store.clear_mailbox(drafts.id).unwrap();
        assert!(store.unsaved_draft(draft).unwrap().is_some());
    }
}
