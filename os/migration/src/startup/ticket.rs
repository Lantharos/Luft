use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use hmac::Mac;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zeroize::Zeroize;

use super::Words;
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
    #[serde(skip)]
    admin: String,
    request: Vec<u8>,
    pub people: BTreeMap<String, [u8; 32]>,
    pub phase: Phase,
    /// The version that prepared the upgrade, which is also the one that's staged.
    pub version: Option<String>,
    pub accounts: Option<[u8; 32]>,
}

fn validate_admin(admin: &str) -> Result<()> {
    ensure!(
        !admin.is_empty()
            && !admin.starts_with(['.', '-'])
            && admin.len() <= 256
            && admin
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)),
        "Invalid administrator"
    );
    Ok(())
}

pub(crate) fn temporary(admin: &str, personal: &[u8]) -> Result<Words> {
    let mut bytes = mac(
        personal,
        b"com.lantharos.Luft/migration-machine/v1",
        admin.as_bytes(),
    )?
    .finalize()
    .into_bytes();
    let key = luft_recovery_key::encode(bytes[..16].try_into().unwrap());
    bytes.zeroize();
    Ok(Words::new(key))
}

pub(crate) fn queue(
    journal: &Path,
    request: &[u8],
    path: &Path,
    recovery: &[u8],
    admin: Option<(&str, &[u8])>,
) -> Result<()> {
    ensure!(
        !journal.with_file_name(FILE).try_exists()?,
        "Already queued"
    );
    let people: BTreeMap<String, [u8; 32]> = serde_json::from_slice(&fs::read(path)?)?;
    if let Some((user, personal)) = admin {
        validate_admin(user)?;
        ensure!(
            people.get(user) == Some(&Sha256::digest(personal).into()),
            "Administrator key does not match"
        );
    }
    let ticket = Ticket {
        admin: admin.map_or("", |(user, _)| user).to_owned(),
        request: request.to_vec(),
        people,
        phase: Phase::Move,
        version: crate::entries::running()?,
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

fn split(bytes: &[u8]) -> Result<(&str, &[u8])> {
    let end = bytes
        .iter()
        .position(|b| *b == b'\n')
        .context("Invalid enrollment")?;
    Ok((std::str::from_utf8(&bytes[..end])?, &bytes[end + 1..]))
}

impl Ticket {
    /// Reads what was requested before anyone has shown that it's authentic.
    pub fn peek(bytes: &[u8]) -> Result<Self> {
        let (admin, data) = split(bytes)?;
        let payload = data
            .len()
            .checked_sub(TAG_SIZE)
            .context("Invalid enrollment")?;
        let mut ticket: Self = serde_json::from_slice(&data[..payload])?;
        ticket.admin = admin.to_owned();
        Ok(ticket)
    }

    /// Whether the drive wasn't encrypted before.
    pub fn encrypts(&self) -> bool {
        !self.admin.is_empty()
    }

    /// Opens the request with one of the `kept` keys, or asks for one.
    pub fn unlock(bytes: &[u8], kept: &[Words]) -> Result<(Self, Words, Option<Words>)> {
        let (admin, data) = split(bytes)?;
        let admin = (!admin.is_empty()).then_some(admin);
        if let Some(name) = admin {
            validate_admin(name)?;
        }
        ensure!(data.len() > TAG_SIZE, "Invalid enrollment");
        let mut kept = kept.iter();
        loop {
            let typed = match kept.next() {
                Some(key) => key.clone(),
                None => super::ask(admin)?,
            };
            let (recovery, personal) = match admin {
                Some(name) => (temporary(name, &typed)?, Some(typed)),
                None => (typed, None),
            };
            if let Some(mut ticket) = Self::open(data, &recovery)? {
                ticket.admin = admin.unwrap_or_default().to_owned();
                return Ok((ticket, recovery, personal));
            }
        }
    }

    fn open(bytes: &[u8], recovery: &[u8]) -> Result<Option<Self>> {
        let (payload, tag) = bytes.split_at(bytes.len() - TAG_SIZE);
        if mac(recovery, DOMAIN, payload)?.verify_slice(tag).is_err() {
            return Ok(None);
        }
        Ok(Some(serde_json::from_slice(payload)?))
    }

    pub fn save(&self, journal: &Path, recovery: &[u8]) -> Result<()> {
        let mut bytes = format!("{}\n", self.admin).into_bytes();
        let start = bytes.len();
        serde_json::to_writer(&mut bytes, self)?;
        let tag = mac(recovery, DOMAIN, &bytes[start..])?
            .finalize()
            .into_bytes();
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

    pub fn is_admin(&self, user: &str) -> bool {
        self.admin == user
    }

    fn prefix(&self) -> Result<&[u8]> {
        self.request
            .get(16..self.request.len().saturating_sub(TAG_SIZE + 1))
            .context("Missing relocation plan")
    }

    pub fn check_request(&self, journal: &Path) -> Result<()> {
        let mut bytes = Vec::new();
        File::open(journal.with_file_name("luft-request"))?
            .take(32768)
            .read_to_end(&mut bytes)?;
        ensure!(self.request == bytes, "Different relocation request");
        if journal.try_exists()? {
            let prefix = self.prefix()?;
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
        let plan = Relocation::load(&mut disk, self.prefix()?)?;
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
