use std::time::Duration;

use rusqlite::{OptionalExtension, Row, params};

use super::mail::replace;
use super::{Located, Store, now, queue, unfinished};
use crate::mail::compose::Draft;
use crate::mail::envelope::Address;
use crate::sync::Operation;

pub struct Outgoing {
    pub id: i64,
    pub account: i64,
    pub raw: Vec<u8>,
    pub sender: String,
    pub recipients: Vec<String>,
    pub bcc: Vec<Address>,
    pub remind_at: Option<i64>,
    pub placed: Option<String>,
}

/// Mail that can still be taken back.
pub struct Waiting {
    pub account: i64,
    pub raw: Vec<u8>,
    pub bcc: Vec<Address>,
    pub remind_after: Option<i64>,
}

pub struct Cancelled {
    pub account: i64,
    pub placed: Option<String>,
}

pub enum Delivery {
    Sent,
    Refused(String),
}

pub struct Reminder {
    pub message_id: String,
    pub account: i64,
    pub subject: String,
}

fn outgoing(row: &Row) -> rusqlite::Result<Outgoing> {
    let recipients: String = row.get(4)?;
    let bcc: String = row.get(7)?;
    Ok(Outgoing {
        id: row.get(0)?,
        account: row.get(1)?,
        raw: row.get(2)?,
        sender: row.get(3)?,
        recipients: serde_json::from_str(&recipients).unwrap_or_default(),
        bcc: serde_json::from_str(&bcc).unwrap_or_default(),
        remind_at: row.get(5)?,
        placed: row.get(6)?,
    })
}

/// What sent the mail: the composer, which is done with it and with the draft
/// it came from, or Mailman itself.
pub enum Sent {
    Composed(Option<Located>),
    Itself,
}

impl Store {
    pub fn queue_outgoing(
        &self,
        outgoing: &Outgoing,
        draft: &Draft,
        send_at: i64,
        sent: Sent,
    ) -> Result<i64, String> {
        let recipients =
            serde_json::to_string(&outgoing.recipients).map_err(|error| error.to_string())?;
        let draft = serde_json::to_string(draft).map_err(|error| error.to_string())?;
        self.writing(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO outbox (account, raw, sender, recipients, draft, send_at, remind_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![outgoing.account, outgoing.raw, outgoing.sender, recipients, draft, send_at, outgoing.remind_at],
            )?;
            let id = transaction.last_insert_rowid();
            if let Sent::Composed(replaced) = sent {
                unfinished::clear(&transaction)?;
                if let Some(replaced) = replaced {
                    replace(&transaction, replaced)?;
                }
            }
            transaction.commit()?;
            Ok(id)
        })
    }

    pub fn due_outgoing(&self) -> Result<Vec<Outgoing>, String> {
        self.reading(|connection| {
            connection
                .prepare_cached("SELECT id, account, raw, sender, recipients, remind_at, placed, json_extract(draft, '$.bcc') FROM outbox WHERE send_at <= ?1 ORDER BY send_at")?
                .query_map([now()], outgoing)?
                .collect()
        })
    }

    /// When there's next something to send, bring back or be reminded of. Mail
    /// that was already due is being sent.
    pub fn next_due(&self, since: i64) -> Result<Option<i64>, String> {
        self.reading(|connection| {
            connection.query_row(
                "SELECT min(due) FROM (SELECT min(send_at) AS due FROM outbox WHERE send_at > ?1
                    UNION ALL SELECT min(snoozed_until) FROM messages WHERE snoozed_until IS NOT NULL
                    UNION ALL SELECT min(remind_at) FROM reminders)",
                [since],
                |row| row.get(0),
            )
        })
    }

    pub fn waiting_outgoing(&self, id: i64) -> Result<Option<Waiting>, String> {
        self.reading(|connection| {
            connection
                .query_row(
                    "SELECT account, raw, json_extract(draft, '$.bcc'), json_extract(draft, '$.remindAfter') FROM outbox WHERE id = ?1 AND send_at > ?2",
                    params![id, now()],
                    |row| {
                        let bcc: String = row.get(2)?;
                        Ok(Waiting {
                            account: row.get(0)?,
                            raw: row.get(1)?,
                            bcc: serde_json::from_str(&bcc).unwrap_or_default(),
                            remind_after: row.get(3)?,
                        })
                    },
                )
                .optional()
        })
    }

    pub fn cancel_outgoing(&self, id: i64) -> Result<Option<Cancelled>, String> {
        self.writing(|connection| {
            connection
                .query_row(
                    "DELETE FROM outbox WHERE id = ?1 AND send_at > ?2 RETURNING account, placed",
                    params![id, now()],
                    |row| {
                        Ok(Cancelled {
                            account: row.get(0)?,
                            placed: row.get(1)?,
                        })
                    },
                )
                .optional()
        })
    }

    pub fn mentions_anywhere_kept(&self, text: &str) -> Result<bool, String> {
        self.reading(|connection| {
            connection.query_row(
                "SELECT EXISTS (SELECT 1 FROM unfinished WHERE instr(composition, ?1))
                    OR EXISTS (SELECT 1 FROM templates WHERE instr(body, ?1))
                    OR EXISTS (SELECT 1 FROM identities WHERE instr(signature, ?1))",
                [text],
                |row| row.get(0),
            )
        })
    }

    pub fn settle_outgoing(
        &self,
        id: i64,
        account: i64,
        follow_up: Option<&Operation>,
    ) -> Result<(), String> {
        self.writing(|connection| {
            let transaction = connection.transaction()?;
            transaction.execute("DELETE FROM outbox WHERE id = ?1", [id])?;
            if let Some(operation) = follow_up {
                queue::push(&transaction, account, operation)?;
            }
            transaction.commit()
        })
    }

    pub fn place_outgoing(&self, id: i64, placed: &str) -> Result<(), String> {
        self.writing(|connection| {
            connection.execute(
                "UPDATE outbox SET placed = ?2 WHERE id = ?1",
                params![id, placed],
            )
        })
        .map(drop)
    }

    pub fn retry_outgoing(&self, id: i64, error: &str, wait: Duration) -> Result<(), String> {
        self.writing(|connection| {
            connection.execute(
                "UPDATE outbox SET error = ?2, send_at = ?3 WHERE id = ?1",
                params![id, error, now() + wait.as_secs() as i64],
            )
        })
        .map(drop)
    }

    pub fn retry_outgoing_now(&self) -> Result<(), String> {
        self.writing(|connection| {
            connection.execute(
                "UPDATE outbox SET send_at = ?1 WHERE error IS NOT NULL AND send_at > ?1",
                [now()],
            )
        })
        .map(drop)
    }

    pub fn add_reminder(
        &self,
        message_id: &str,
        account: i64,
        subject: &str,
        at: i64,
    ) -> Result<(), String> {
        self.writing(|connection| {
            connection.execute(
                "INSERT OR REPLACE INTO reminders (message_id, account, subject, remind_at) VALUES (?1, ?2, ?3, ?4)",
                params![message_id, account, subject, at],
            )
        })
        .map(drop)
    }

    pub fn due_reminders(&self) -> Result<Vec<Reminder>, String> {
        self.writing(|connection| {
            connection
                .prepare_cached("DELETE FROM reminders WHERE remind_at <= ?1 RETURNING message_id, account, subject")?
                .query_map([now()], |row| Ok(Reminder { message_id: row.get(0)?, account: row.get(1)?, subject: row.get(2)? }))?
                .collect()
        })
    }

    pub fn has_reply(&self, message_id: &str, own_address: &str) -> Result<bool, String> {
        self.reading(|connection| {
            connection.query_row(
                "SELECT EXISTS (SELECT 1 FROM messages WHERE thread = (SELECT thread FROM links WHERE message_id = ?1)
                    AND (in_reply_to = ?1 OR instr(refs, ?1) > 0) AND sender != ?2)",
                params![message_id, own_address],
                |row| row.get(0),
            )
        })
    }

    pub fn nudge(&self, message_id: &str) -> Result<Option<i64>, String> {
        self.writing(|connection| {
            connection
                .query_row(
                    "UPDATE messages SET remind_at = ?2 WHERE message_id = ?1 RETURNING thread",
                    params![message_id, now()],
                    |row| row.get(0),
                )
                .optional()
        })
    }

    pub fn clear_nudges(&self, ids: &[i64]) -> Result<(), String> {
        self.writing(|connection| {
            let transaction = connection.transaction()?;
            {
                let mut clear = transaction.prepare_cached("UPDATE messages SET remind_at = NULL WHERE thread = (SELECT thread FROM messages WHERE id = ?1)")?;
                for id in ids {
                    clear.execute([id])?;
                }
            }
            transaction.commit()
        })
    }
}
