use std::collections::HashMap;

use rusqlite::{Connection, OptionalExtension, params};

use super::{Flag, Store};
use crate::sync::Operation;

pub struct Queued {
    pub id: i64,
    pub operation: String,
    pub attempts: i64,
}

pub(super) fn push(
    connection: &Connection,
    account: i64,
    operation: &Operation,
) -> rusqlite::Result<()> {
    let operation = serde_json::to_string(operation)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(error.into()))?;
    connection
        .execute(
            "INSERT INTO operations (account, operation) VALUES (?1, ?2)",
            params![account, operation],
        )
        .map(drop)
}

/// The flag changes the server hasn't been told about yet, by what it calls
/// each message in `mailbox`.
pub(super) fn pending_flags(
    connection: &Connection,
    mailbox: i64,
) -> rusqlite::Result<HashMap<String, Vec<(Flag, bool)>>> {
    let operations: Vec<String> = connection
        .prepare_cached(
            "SELECT operation FROM operations
             WHERE account = (SELECT account FROM mailboxes WHERE id = ?1) AND operation ->> 'kind' = 'flag'
             ORDER BY id",
        )?
        .query_map([mailbox], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let mut remote =
        connection.prepare_cached("SELECT remote FROM messages WHERE id = ?1 AND mailbox = ?2")?;
    let mut pending: HashMap<String, Vec<(Flag, bool)>> = HashMap::new();
    for operation in operations {
        let Ok(Operation::Flag {
            messages,
            flag,
            value,
            ..
        }) = serde_json::from_str(&operation)
        else {
            continue;
        };
        for target in messages {
            let found = remote
                .query_row(params![target.id, mailbox], |row| row.get(0))
                .optional()?;
            if let Some(found) = found {
                pending.entry(found).or_default().push((flag, value));
            }
        }
    }
    Ok(pending)
}

impl Store {
    pub fn enqueue(&self, account: i64, operation: &Operation) -> Result<(), String> {
        self.writing(|connection| push(connection, account, operation))
    }

    pub fn queued(&self, account: i64) -> Result<Vec<Queued>, String> {
        self.reading(|connection| {
            connection
                .prepare_cached(
                    "SELECT id, operation, attempts FROM operations WHERE account = ?1 ORDER BY id",
                )?
                .query_map([account], |row| {
                    Ok(Queued {
                        id: row.get(0)?,
                        operation: row.get(1)?,
                        attempts: row.get(2)?,
                    })
                })?
                .collect()
        })
    }

    pub fn dequeue(&self, id: i64) -> Result<(), String> {
        self.writing(|connection| connection.execute("DELETE FROM operations WHERE id = ?1", [id]))
            .map(drop)
    }

    pub fn attempted(&self, id: i64) -> Result<(), String> {
        self.writing(|connection| {
            connection.execute(
                "UPDATE operations SET attempts = attempts + 1 WHERE id = ?1",
                [id],
            )
        })
        .map(drop)
    }
}

#[cfg(test)]
mod tests {
    use crate::store::fixture::Account;
    use crate::store::{Flag, Flags};
    use crate::sync::Operation;
    use crate::sync::ops::Target;

    #[test]
    fn a_flag_change_still_waiting_survives_what_the_server_says() {
        let account = Account::new();
        let inbox = &account.inbox;
        let id = account.sync(inbox, "7")[0];
        account.store.set_flag(&[id], Flag::Seen, true).unwrap();
        account
            .store
            .enqueue(
                account.id,
                &Operation::Flag {
                    mailbox: inbox.id,
                    messages: vec![Target {
                        id,
                        remote: "7".into(),
                    }],
                    flag: Flag::Seen,
                    value: true,
                },
            )
            .unwrap();

        let server = [("7".to_owned(), Flags::default())];
        assert_eq!(account.store.update_flags(inbox.id, &server).unwrap(), 0);

        let queued = account.store.queued(account.id).unwrap();
        account.store.dequeue(queued[0].id).unwrap();
        assert_eq!(account.store.update_flags(inbox.id, &server).unwrap(), 1);
    }
}
