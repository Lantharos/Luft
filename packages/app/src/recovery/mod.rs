mod sheet;

use std::collections::HashMap;
use std::fmt::Display;
use std::fs::{File, OpenOptions};
use std::io::{self, Seek, Write};
use std::os::fd::{AsFd, FromRawFd};
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use zbus::{Fd, Variant};

use crate::portal::{self, FileChooser, Response, uri_path};
use sheet::{Block, Font};

const GROUPS_PER_LINE: usize = 4;
const LONGEST_GROUP: usize = 12;
const WIDEST_ROW: usize = 40;
const WORDS_PER_LINE: usize = 3;

/// A recovery key to keep, with what to say about it in the person's language.
pub struct Sheet<'a> {
    pub key: &'a str,
    pub title: String,
    /// What the key opens.
    pub subject: String,
    pub explanation: String,
}

pub fn computer() -> String {
    std::fs::read_to_string("/proc/sys/kernel/hostname")
        .map(|name| name.trim().to_owned())
        .unwrap_or_default()
}

/// What to tell people when `error` stopped something, which goes to the journal.
fn explained<E: Display>(problem: &str) -> impl Fn(E) -> String {
    move |error| {
        eprintln!("{problem}: {error}");
        problem.to_owned()
    }
}

impl Sheet<'_> {
    fn words(&self) -> Option<Vec<&str>> {
        let words: Vec<&str> = self.key.split(' ').collect();
        (words.len() > 1).then_some(words)
    }

    fn key_rows(&self) -> Vec<String> {
        match self.words() {
            Some(words) => words
                .chunks(WORDS_PER_LINE)
                .enumerate()
                .map(|(row, words)| {
                    let cells: Vec<String> = words
                        .iter()
                        .enumerate()
                        .map(|(column, word)| {
                            format!("{:>2} {word:<9}", row * WORDS_PER_LINE + column + 1)
                        })
                        .collect();
                    cells.join("  ").trim_end().to_owned()
                })
                .collect(),
            None => {
                let key = self.key.to_ascii_uppercase();
                let groups: Vec<&str> = key.split('-').collect();
                if groups.iter().any(|group| group.len() > LONGEST_GROUP) {
                    return vec![key];
                }
                groups
                    .chunks(GROUPS_PER_LINE)
                    .map(|chunk| chunk.join("-"))
                    .collect()
            }
        }
    }

    fn text(&self) -> String {
        let mut text = format!(
            "{}\n{}\n\n{}\n\n",
            self.title,
            self.subject,
            self.key_rows().join("\n")
        );
        if self.words().is_some() {
            text.push_str(self.key);
            text.push_str("\n\n");
        }
        text.push_str(&self.explanation);
        text.push('\n');
        text
    }

    fn blocks(&self) -> Vec<Block> {
        let mut blocks = vec![
            Block {
                font: Font::Heading,
                size: 22.0,
                gap: 0.0,
                text: self.title.clone(),
            },
            Block {
                font: Font::Text,
                size: 12.0,
                gap: 26.0,
                text: self.subject.clone(),
            },
        ];
        blocks.extend(
            self.key_rows()
                .into_iter()
                .enumerate()
                .map(|(index, row)| Block {
                    font: Font::Key,
                    size: if row.len() > WIDEST_ROW { 11.0 } else { 18.0 },
                    gap: if index == 0 { 60.0 } else { 32.0 },
                    text: row,
                }),
        );
        if self.words().is_some() {
            blocks.push(Block {
                font: Font::Text,
                size: 12.0,
                gap: 40.0,
                text: self.key.to_owned(),
            });
        }
        blocks.push(Block {
            font: Font::Text,
            size: 12.0,
            gap: 52.0,
            text: self.explanation.clone(),
        });
        blocks
    }

    /// Writes the sheet into `folder`, or gives `problem` when it can't.
    pub fn save_into(
        &self,
        folder: &Path,
        file_name: &str,
        problem: &str,
    ) -> Result<PathBuf, String> {
        let path = folder.join(file_name);
        self.write(File::create(&path))
            .map_err(explained(problem))?;
        Ok(path)
    }

    fn write(&self, file: io::Result<File>) -> io::Result<()> {
        let mut file = file?;
        file.write_all(self.text().as_bytes())?;
        file.sync_all()
    }

    /// Asks where to save the sheet in a chooser called `title`, starting in
    /// `folder` when there is one, and says where it went. Gives `problem`
    /// when it can't be saved there.
    pub async fn save(
        &self,
        title: &str,
        file_name: &str,
        folder: Option<&Path>,
        problem: &str,
    ) -> Result<Option<PathBuf>, String> {
        let Some(uri) = FileChooser {
            title,
            current_name: Some(file_name),
            current_folder: folder,
            ..FileChooser::default()
        }
        .save()
        .await
        .map_err(explained(problem))?
        else {
            return Ok(None);
        };
        let path = uri_path(&uri)
            .ok_or_else(|| format!("{uri} isn't a file"))
            .map_err(explained(problem))?;
        let file = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(&path);
        self.write(file).map_err(explained(problem))?;
        Ok(Some(path))
    }

    /// Prints the sheet, unless people cancel it. Gives `problem` when it can't.
    pub async fn print(&self, problem: &str) -> Result<bool, String> {
        let document = sheet::pdf(&self.blocks())
            .map_err(explained(problem))
            .and_then(|pdf| sealed_file(&pdf).map_err(explained(problem)))?;
        let (response, _) = portal::request("org.freedesktop.portal.Print", "Print", |token| {
            let options = HashMap::from([("handle_token", Variant::from(token))]);
            ("", &self.title, Fd::from(document.as_fd()), options)
        })
        .await
        .map_err(explained(problem))?;
        match response {
            Response::Answered => Ok(true),
            Response::Cancelled => Ok(false),
            Response::Ended => Err(problem.to_owned()),
        }
    }
}

fn sealed_file(bytes: &[u8]) -> io::Result<File> {
    let descriptor = unsafe { libc::memfd_create(c"recovery-key".as_ptr(), libc::MFD_CLOEXEC) };
    if descriptor < 0 {
        return Err(io::Error::last_os_error());
    }
    let mut file = unsafe { File::from_raw_fd(descriptor) };
    file.write_all(bytes)?;
    file.rewind()?;
    Ok(file)
}
