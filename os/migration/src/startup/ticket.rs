use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use hmac::Mac;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{Relocation, TAG_SIZE, mac, offline::Partition};

const DOMAIN: &[u8] = b"com.lantharos.Luft/offline-enrollment/v1";
const FILE: &str = "luft-enroll";
const LIMIT: u64 = 128 * 1024;

#[derive(Serialize, Deserialize, PartialEq)]
pub(super) enum Phase {
    Move,
    Release,
    Import,
}

#[derive(Serialize, Deserialize)]
pub(super) struct Ticket {
    request: Vec<u8>,
    pub people: BTreeMap<String, [u8; 32]>,
    pub phase: Phase,
    pub accounts: Option<[u8; 32]>,
}

pub(crate) fn queue(journal: &Path, request: &[u8], path: &Path, recovery: &[u8]) -> Result<()> {
    ensure!(
        !journal.with_file_name(FILE).try_exists()?,
        "Already queued"
    );
    let ticket = Ticket {
        request: request.to_vec(),
        people: serde_json::from_slice(&fs::read(path)?)?,
        phase: Phase::Move,
        accounts: None,
    };
    ensure!((1..=15).contains(&ticket.people.len()), "Missing accounts");
    ticket.save(journal, recovery)
}

pub(super) fn read(journal: &Path) -> Result<Option<Vec<u8>>> {
    let path = journal.with_file_name(FILE);
    if !path.try_exists()? {
        return Ok(None);
    }
    let mut bytes = Vec::new();
    File::open(path)?.take(LIMIT).read_to_end(&mut bytes)?;
    ensure!(
        (TAG_SIZE + 1..LIMIT as usize).contains(&bytes.len()),
        "Invalid enrollment"
    );
    Ok(Some(bytes))
}

impl Ticket {
    pub fn open(bytes: &[u8], recovery: &[u8]) -> Result<Option<Self>> {
        let (payload, tag) = bytes.split_at(bytes.len() - TAG_SIZE);
        if mac(recovery, DOMAIN, payload)?.verify_slice(tag).is_err() {
            return Ok(None);
        }
        Ok(Some(serde_json::from_slice(payload)?))
    }

    pub fn save(&self, journal: &Path, recovery: &[u8]) -> Result<()> {
        let mut bytes = serde_json::to_vec(self)?;
        let tag = mac(recovery, DOMAIN, &bytes)?.finalize().into_bytes();
        bytes.extend_from_slice(&tag);
        ensure!(bytes.len() < LIMIT as usize, "Enrollment too large");
        let path = journal.with_file_name(FILE);
        let temp = path.with_extension("tmp");
        let mut file = File::create(&temp)?;
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(temp, &path)?;
        File::open(path.parent().unwrap())?.sync_all()?;
        ensure!(fs::read(path)? == bytes, "Enrollment failed verification");
        Ok(())
    }

    pub fn check_request(&self, journal: &Path) -> Result<()> {
        let mut bytes = Vec::new();
        File::open(journal.with_file_name("luft-request"))?
            .take(32768)
            .read_to_end(&mut bytes)?;
        ensure!(self.request == bytes, "Different relocation request");
        if journal.try_exists()? {
            let prefix = &self.request[16..self.request.len() - TAG_SIZE];
            let mut header = vec![0; 4 + prefix.len()];
            File::open(journal)?.read_exact(&mut header)?;
            ensure!(
                header[..4] == (prefix.len() as u32).to_le_bytes() && &header[4..] == prefix,
                "Different relocation journal"
            );
        }
        Ok(())
    }

    pub fn plan(&self, boot: &Partition) -> Result<Relocation> {
        let mut disk = boot.disk(false)?;
        let prefix = self
            .request
            .get(16..self.request.len().saturating_sub(TAG_SIZE))
            .context("Missing relocation plan")?;
        let plan = Relocation::load(&mut disk, prefix)?;
        plan.layout.check_boot(boot)?;
        Ok(plan)
    }

    pub fn machine(&self) -> Result<Uuid> {
        Ok(Uuid::from_slice(&self.request[..16])?)
    }

    pub fn partition(&self, state: bool) -> Result<PathBuf> {
        let offset = if state { 32 } else { 16 };
        let id = Uuid::from_slice(&self.request[offset..offset + 16])?;
        Ok(Path::new("/dev/disk/by-partuuid").join(id.to_string()))
    }
}

pub(super) fn remove(journal: &Path) -> Result<()> {
    fs::remove_file(journal.with_file_name(FILE))?;
    File::open(journal.parent().unwrap())?.sync_all()?;
    Ok(())
}
