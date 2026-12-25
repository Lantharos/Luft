use std::collections::HashMap;
use std::path::Path;

use rusqlite::types::ToSql;
use rusqlite::{
    Connection, InterruptHandle, OptionalExtension, Transaction, params, params_from_iter,
};

pub const FILE: &str = "contents-3.sqlite";
const SPARE_PAGES: i64 = 4096;
const SCHEMA: &str = "
PRAGMA auto_vacuum = INCREMENTAL;
PRAGMA journal_mode = WAL;
PRAGMA journal_size_limit = 16777216;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY,
    path TEXT NOT NULL UNIQUE,
    modified INTEGER NOT NULL,
    size INTEGER NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS words USING fts5(
    body,
    tokenize = 'unicode61 remove_diacritics 2'
);
";
const SHORTEST_QUERY: usize = 3;
const SNIPPET_WORDS: i64 = 14;

pub struct Store {
    connection: Connection,
}

pub struct Known {
    pub modified: i64,
    pub size: u64,
}

pub struct Written {
    pub id: i64,
    pub replaced: bool,
    pub text: String,
}

pub fn words(query: &str) -> Vec<String> {
    query
        .split(|character: char| !character.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

fn one_line(snippet: &str) -> String {
    snippet.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn expression(words: &[String]) -> Option<String> {
    if words.iter().map(|word| word.chars().count()).sum::<usize>() < SHORTEST_QUERY {
        return None;
    }
    let (last, rest) = words.split_last()?;
    let mut terms: Vec<String> = rest.iter().map(|word| format!("\"{word}\"")).collect();
    terms.push(format!("\"{last}\"*"));
    Some(terms.join(" "))
}

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(SCHEMA)?;
        Ok(Self { connection })
    }

    pub fn interrupt_handle(&self) -> InterruptHandle {
        self.connection.get_interrupt_handle()
    }

    pub fn known(&self) -> rusqlite::Result<HashMap<String, Known>> {
        let mut statement = self
            .connection
            .prepare("SELECT path, modified, size FROM files")?;
        statement
            .query_map([], |row| {
                Ok((
                    row.get(0)?,
                    Known {
                        modified: row.get(1)?,
                        size: row.get::<_, i64>(2)? as u64,
                    },
                ))
            })?
            .collect()
    }

    pub fn transaction(&mut self) -> rusqlite::Result<Transaction<'_>> {
        self.connection.transaction()
    }

    pub fn give_back(&self) -> rusqlite::Result<()> {
        let free: i64 = self
            .connection
            .query_row("PRAGMA freelist_count", [], |row| row.get(0))?;
        if free > SPARE_PAGES {
            let surplus = free - SPARE_PAGES;
            let vacuum = format!("PRAGMA incremental_vacuum({surplus})");
            let mut statement = self.connection.prepare(&vacuum)?;
            let mut steps = statement.query([])?;
            while steps.next()?.is_some() {}
        }
        Ok(())
    }

    pub fn search(
        &self,
        words: &[String],
        limit: usize,
    ) -> rusqlite::Result<Vec<(String, String)>> {
        let Some(expression) = expression(words) else {
            return Ok(Vec::new());
        };
        let mut statement = self.connection.prepare_cached(
            "SELECT files.path, snippet(words, 0, '', '', '…', ?3)
             FROM words JOIN files ON files.id = words.rowid
             WHERE words MATCH ?1 ORDER BY rank LIMIT ?2",
        )?;
        statement
            .query_map(params![expression, limit as i64, SNIPPET_WORDS], |row| {
                let snippet: String = row.get(1)?;
                Ok((row.get(0)?, one_line(&snippet)))
            })?
            .collect()
    }
}

pub fn put(
    transaction: &Transaction,
    path: &str,
    modified: i64,
    size: i64,
) -> rusqlite::Result<i64> {
    transaction
        .prepare_cached(
            "INSERT INTO files (path, modified, size) VALUES (?1, ?2, ?3)
             ON CONFLICT (path) DO UPDATE SET modified = excluded.modified, size = excluded.size
             RETURNING id",
        )?
        .query_row(params![path, modified, size], |row| row.get(0))
}

pub fn write(transaction: &Transaction, written: &[Written]) -> rusqlite::Result<()> {
    for file in written.iter().filter(|file| file.replaced) {
        transaction.execute("DELETE FROM words WHERE rowid = ?1", [file.id])?;
    }
    let texts: Vec<&Written> = written
        .iter()
        .filter(|file| !file.text.is_empty())
        .collect();
    if texts.is_empty() {
        return Ok(());
    }
    let rows = vec!["(?, ?)"; texts.len()].join(", ");
    let values = texts
        .iter()
        .flat_map(|file| [&file.id as &dyn ToSql, &file.text as &dyn ToSql]);
    transaction
        .prepare_cached(&format!("INSERT INTO words (rowid, body) VALUES {rows}"))?
        .execute(params_from_iter(values))?;
    Ok(())
}

pub fn stored(transaction: &Transaction, path: &str) -> rusqlite::Result<Option<Known>> {
    transaction
        .prepare_cached("SELECT modified, size FROM files WHERE path = ?1")?
        .query_row([path], |row| {
            Ok(Known {
                modified: row.get(0)?,
                size: row.get::<_, i64>(1)? as u64,
            })
        })
        .optional()
}

/// Forgets a file, or everything in a folder, and says how many files that
/// were, at most `limit`.
pub fn forget(transaction: &Transaction, path: &Path, limit: usize) -> rusqlite::Result<usize> {
    let Some(path) = path.to_str() else {
        return Ok(0);
    };
    let mut statement = transaction.prepare_cached(
        "DELETE FROM files WHERE id IN (
             SELECT id FROM files WHERE path = ?1
             UNION ALL
             SELECT id FROM files WHERE path >= ?1 || '/' AND path < ?1 || '0'
             LIMIT ?2
         ) RETURNING id",
    )?;
    let ids: Vec<i64> = statement
        .query_map(params![path, limit as i64], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let mut statement = transaction.prepare_cached("DELETE FROM words WHERE rowid = ?1")?;
    for id in &ids {
        statement.execute([id])?;
    }
    Ok(ids.len())
}

pub fn remove(transaction: &Transaction, path: &str) -> rusqlite::Result<()> {
    let id: Option<i64> = transaction
        .query_row(
            "DELETE FROM files WHERE path = ?1 RETURNING id",
            [path],
            |row| row.get(0),
        )
        .optional()?;
    if let Some(id) = id {
        transaction.execute("DELETE FROM words WHERE rowid = ?1", [id])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shows_the_words_around_a_match_on_one_line() {
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        let transaction = store.transaction().unwrap();
        let id = put(&transaction, "/home/someone/notes.txt", 0, 0).unwrap();
        let text = format!(
            "{}\nthe harbour\n  ferry leaves at nine\n{}",
            "before ".repeat(40),
            "after ".repeat(40)
        );
        write(
            &transaction,
            &[Written {
                id,
                replaced: false,
                text,
            }],
        )
        .unwrap();
        transaction.commit().unwrap();

        let found = store.search(&words("ferry"), 5).unwrap();

        assert_eq!(found.len(), 1);
        assert_eq!(found[0].0, "/home/someone/notes.txt");
        assert!(found[0].1.contains("the harbour ferry leaves at nine"));
        assert!(found[0].1.starts_with('…') && found[0].1.ends_with('…'));
    }
}
