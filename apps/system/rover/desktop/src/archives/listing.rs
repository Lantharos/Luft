use std::fs::File;
use std::io::{BufRead, BufReader, Read};
use std::path::Path;

use super::extract::{Codec, Format, decoder, detect, sniff};

const STREAM_LIMIT: u64 = 16 << 20;
const ENTRY_LIMIT: usize = 512;

#[derive(Default)]
pub struct ArchiveListing {
    pub entries: Vec<(bool, String)>,
    pub truncated: bool,
}

impl ArchiveListing {
    fn add(&mut self, directory: bool, name: &str) -> bool {
        if self.entries.len() == ENTRY_LIMIT {
            self.truncated = true;
            return false;
        }
        let name = name.trim_end_matches('/');
        let short = name.chars().take(512).collect::<String>();
        let label = if short.len() < name.len() {
            format!("{short}…")
        } else {
            short
        };
        self.entries.push((directory, label));
        true
    }

    fn tar<R: Read>(&mut self, entries: tar::Entries<'_, R>) -> Option<()> {
        for entry in entries {
            let entry = entry.ok()?;
            if !self.add(
                entry.header().entry_type().is_dir(),
                &entry.path().ok()?.to_string_lossy(),
            ) {
                break;
            }
        }
        Some(())
    }
}

pub fn archive_listing(path: &Path) -> Option<ArchiveListing> {
    let (format, _) = detect(path)?;
    let mut listing = ArchiveListing::default();
    let mut reader = BufReader::new(File::open(path).ok()?);
    match format {
        Format::Zip => {
            let archive = zip::ZipArchive::new(reader).ok()?;
            for name in archive.file_names() {
                let name = name.ok()?;
                if !listing.add(name.ends_with('/'), &name) {
                    break;
                }
            }
        }
        Format::SevenZip => {
            let archive = sevenz_rust2::ArchiveReader::new_with_memory_limit(
                reader,
                Default::default(),
                32 * 1024,
            )
            .ok()?;
            for entry in &archive.archive().files {
                if !listing.add(entry.is_directory, &entry.name) {
                    break;
                }
            }
        }
        Format::Tar => {
            let codec = sniff(reader.fill_buf().ok()?).unwrap_or(Codec::Plain);
            if matches!(codec, Codec::Plain) {
                listing.tar(tar::Archive::new(reader).entries_with_seek().ok()?)?;
            } else {
                let mut stream = decoder(codec, reader).ok()?.take(STREAM_LIMIT);
                let read = listing.tar(tar::Archive::new(&mut stream).entries().ok()?);
                if stream.limit() == 0 {
                    listing.truncated = true;
                } else {
                    read?;
                }
            }
        }
        Format::Stream(_) => return None,
    }
    Some(listing)
}
