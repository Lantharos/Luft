use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::path::Path;

use anyhow::{Context, Result, bail};

use crate::system::host::command::Tool;

const DEVICE: &str = "/dev/tpmrm0";
const SECURE_BOOT_PCR: &str = "/sys/class/tpm/tpm0/pcr-sha256/7";
const NO_SESSIONS: u16 = 0x8001;
const TEST_PARMS: u32 = 0x018a;
const LOAD_EXTERNAL: u32 = 0x0167;
const VERIFY_SIGNATURE: u32 = 0x0177;
const RSA: u16 = 0x0001;
const SHA256: u16 = 0x000b;
const RSASSA: u16 = 0x0014;
const NULL: u16 = 0x0010;
const OWNER: u32 = 0x4000_0001;
const SIGNS_AND_DECRYPTS: u32 = 0x0006_0040;
const FORMAT_ONE: u32 = 0x80;
const ERROR_NUMBER: u32 = 0x3f;
const ASYMMETRIC: u32 = 0x01;
const VALUE: u32 = 0x04;
const KEY_SIZE: u32 = 0x07;
const SIGNATURE: u32 = 0x1b;
const HEADER: usize = 10;
const LONGEST_RESPONSE: usize = 4096;

#[derive(Clone, Debug, Default)]
pub struct Tpm {
    pub present: bool,
    pub version: String,
    pub usable: bool,
    pub reason: String,
}

fn version() -> Option<String> {
    let major = std::fs::read_to_string("/sys/class/tpm/tpm0/tpm_version_major").ok()?;
    Some(match major.trim() {
        "2" => "2.0".to_owned(),
        "1" => "1.2".to_owned(),
        other => other.to_owned(),
    })
}

fn readiness() -> Result<(), &'static str> {
    let report = Tool::new("systemd-analyze")
        .arg("has-tpm2")
        .output()
        .unwrap_or_else(|error| error.to_string());
    let missing = |part: &str| report.lines().any(|line| line.trim() == format!("-{part}"));
    if missing("firmware") {
        Err(
            "The firmware didn't set up the TPM at startup, so it can't vouch for how the computer started.",
        )
    } else if missing("driver") || missing("subsystem") {
        Err("The TPM isn't responding.")
    } else if missing("libraries") {
        Err("TPM support isn't installed.")
    } else {
        Ok(())
    }
}

pub fn secure_boot_pcr() -> Option<String> {
    std::fs::read_to_string(SECURE_BOOT_PCR)
        .ok()
        .map(|value| value.trim().to_ascii_lowercase())
}

pub fn detect() -> Tpm {
    let Some(version) = version() else {
        return Tpm {
            reason:
                "This computer doesn't have a TPM, or it's turned off in the firmware settings."
                    .to_owned(),
            ..Tpm::default()
        };
    };
    if version != "2.0" {
        return Tpm {
            present: true,
            reason: format!(
                "This computer's TPM is version {version}, which is too old to protect the disk."
            ),
            version,
            ..Tpm::default()
        };
    }
    let failure = if Path::new(DEVICE).exists() {
        readiness().err()
    } else {
        Some("The TPM isn't responding.")
    };
    Tpm {
        present: true,
        usable: failure.is_none(),
        reason: failure.unwrap_or_default().to_owned(),
        version,
    }
}

struct Commands(File);

impl Commands {
    fn open() -> Result<Self> {
        OpenOptions::new()
            .read(true)
            .write(true)
            .open(DEVICE)
            .map(Self)
            .context("The TPM isn't responding.")
    }

    fn run(&mut self, code: u32, body: &[u8]) -> Result<(u32, Vec<u8>)> {
        let mut command = Vec::with_capacity(HEADER + body.len());
        command.extend(NO_SESSIONS.to_be_bytes());
        command.extend(((HEADER + body.len()) as u32).to_be_bytes());
        command.extend(code.to_be_bytes());
        command.extend(body);
        self.0.write_all(&command)?;
        let mut response = vec![0; LONGEST_RESPONSE];
        let size = self.0.read(&mut response)?;
        response.truncate(size);
        let answer = response
            .get(HEADER - 4..HEADER)
            .context("The TPM's answer was cut short")?;
        let answer = u32::from_be_bytes([answer[0], answer[1], answer[2], answer[3]]);
        Ok((answer, response.split_off(HEADER)))
    }
}

fn refuses_key(answer: u32) -> bool {
    answer & FORMAT_ONE != 0 && matches!(answer & ERROR_NUMBER, ASYMMETRIC | VALUE | KEY_SIZE)
}

fn rsa_parameters(bits: u16) -> Vec<u8> {
    [
        NULL.to_be_bytes().as_slice(),
        &NULL.to_be_bytes(),
        &bits.to_be_bytes(),
        &0u32.to_be_bytes(),
    ]
    .concat()
}

/// Whether the TPM works with RSA keys of `bits`, which TPM2_TestParms answers without making
/// a key.
pub fn checks_rsa(bits: u16) -> Result<bool> {
    let body = [RSA.to_be_bytes().as_slice(), &rsa_parameters(bits)].concat();
    match Commands::open()?.run(TEST_PARMS, &body)?.0 {
        0 => Ok(true),
        answer if refuses_key(answer) => Ok(false),
        answer => bail!("The TPM answered {answer:#x} when asked about {bits}-bit RSA keys"),
    }
}

/// Whether the TPM verifies `signature`, RSA with SHA-256 over `digest`, with the public key
/// `modulus`, as it has to before it unlocks a disk for a signed policy.
pub fn verifies_rsa(modulus: &[u8], digest: &[u8], signature: &[u8]) -> Result<bool> {
    let bits = (modulus.len() * 8) as u16;
    let public = [
        RSA.to_be_bytes().as_slice(),
        &SHA256.to_be_bytes(),
        &SIGNS_AND_DECRYPTS.to_be_bytes(),
        &0u16.to_be_bytes(),
        &rsa_parameters(bits),
        &(modulus.len() as u16).to_be_bytes(),
        modulus,
    ]
    .concat();
    let key = [
        0u16.to_be_bytes().as_slice(),
        &(public.len() as u16).to_be_bytes(),
        &public,
        &OWNER.to_be_bytes(),
    ]
    .concat();
    let mut tpm = Commands::open()?;
    let (answer, loaded) = tpm.run(LOAD_EXTERNAL, &key)?;
    if refuses_key(answer) {
        return Ok(false);
    }
    let handle = loaded
        .get(..4)
        .filter(|_| answer == 0)
        .with_context(|| format!("The TPM answered {answer:#x} to a {bits}-bit RSA key"))?;
    let signed = [
        handle,
        &(digest.len() as u16).to_be_bytes(),
        digest,
        &RSASSA.to_be_bytes(),
        &SHA256.to_be_bytes(),
        &(signature.len() as u16).to_be_bytes(),
        signature,
    ]
    .concat();
    match tpm.run(VERIFY_SIGNATURE, &signed)?.0 {
        0 => Ok(true),
        answer if answer & FORMAT_ONE != 0 && answer & ERROR_NUMBER == SIGNATURE => Ok(false),
        answer => bail!("The TPM answered {answer:#x} to a signature by a {bits}-bit RSA key"),
    }
}
