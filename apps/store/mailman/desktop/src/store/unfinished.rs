use rusqlite::{Connection, OptionalExtension};

use super::Store;
use crate::mail::compose::Composition;

pub(super) fn clear(connection: &Connection) -> rusqlite::Result<()> {
    connection.execute("DELETE FROM unfinished", []).map(drop)
}

impl Store {
    pub fn keep_unfinished(&self, composition: Option<&Composition>) -> Result<(), String> {
        let Some(composition) = composition else {
            return self.writing(|connection| clear(connection));
        };
        let kept = serde_json::to_string(composition).map_err(|error| error.to_string())?;
        self.writing(|connection| {
            connection.execute(
                "INSERT OR REPLACE INTO unfinished (id, composition) VALUES (1, ?1)",
                [kept],
            )
        })
        .map(drop)
    }

    pub fn unfinished(&self) -> Result<Option<Composition>, String> {
        self.reading(|connection| {
            connection
                .query_row("SELECT composition FROM unfinished", [], |row| {
                    row.get::<_, String>(0)
                })
                .optional()
        })?
        .map(|kept| serde_json::from_str(&kept).map_err(|error| error.to_string()))
        .transpose()
    }

    pub fn has_unfinished(&self) -> bool {
        self.reading(|connection| {
            connection.query_row("SELECT EXISTS (SELECT 1 FROM unfinished)", [], |row| {
                row.get(0)
            })
        })
        .unwrap_or(false)
    }
}
