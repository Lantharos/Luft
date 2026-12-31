use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};

use super::request::Request;
use crate::boot::startup;
use crate::disk::unlock::seal;
use crate::errors::Unsupported;
use crate::paths;
use crate::system::firmware::efi::{self, SecureBoot};
use crate::system::firmware::eventlog::hex;
use crate::system::host::command::Tool;
use crate::system::secrets::scratch::Scratch;
use crate::system::secrets::secret::Secret;

const AUTOMATIC_ATTEMPTS: u32 = 3;
const CODES: u64 = 100_000_000;
pub const BLUE_SCREEN_SECONDS: u32 = 60;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Enrollment {
    None,
    Pending,
    Enrolled,
}

impl Enrollment {
    pub fn name(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Pending => "pending",
            Self::Enrolled => "enrolled",
        }
    }
}

fn all_in(ours: &[Vec<u8>], certificates: &[Vec<u8>]) -> bool {
    !ours.is_empty() && ours.iter().all(|ours| certificates.contains(ours))
}

fn enrollment_of(ours: &[Vec<u8>]) -> Enrollment {
    let mut known = efi::enrolled_certificates();
    if all_in(ours, &known) {
        return Enrollment::Enrolled;
    }
    known.extend(efi::requested_certificates());
    if all_in(ours, &known) {
        Enrollment::Pending
    } else {
        Enrollment::None
    }
}

/// Whether shim trusts the keys this image's startup is signed with.
pub fn enrollment() -> Enrollment {
    enrollment_of(&super::certificates())
}

/// Whether shim also trusts the key Luft is moving to, when this image ships one.
pub fn next_key() -> Option<Enrollment> {
    super::next_certificate().map(|next| enrollment_of(&[next]))
}

/// Whether this computer can start files that are each signed with the keys of one entry in
/// `signers`, whose certificates it names by their SHA-256. Without Secure Boot, or through
/// "Luft without its key", it starts any.
pub fn starts(signers: &[String]) -> bool {
    if efi::secure_boot() != SecureBoot::On || enrollment() != Enrollment::Enrolled {
        return true;
    }
    let trusted: Vec<String> = efi::enrolled_certificates()
        .iter()
        .map(|certificate| hex(&Sha256::digest(certificate)))
        .collect();
    signers.iter().all(|keys| {
        keys.split_ascii_whitespace()
            .any(|key| trusted.iter().any(|trusted| trusted == key))
    })
}

fn asked() -> Enrollment {
    let mut ours = super::certificates();
    ours.extend(super::next_certificate());
    enrollment_of(&ours)
}

fn not_enrolled() -> Vec<PathBuf> {
    let enrolled = efi::enrolled_certificates();
    super::certificate_files()
        .into_iter()
        .chain([PathBuf::from(super::NEXT_CERTIFICATE)])
        .filter(|path| std::fs::read(path).is_ok_and(|ours| !enrolled.contains(&ours)))
        .collect()
}

pub(super) fn one_time_code() -> Result<String> {
    loop {
        let mut bytes = [0u8; 8];
        getrandom::fill(&mut bytes)?;
        let drawn = u64::from_le_bytes(bytes);
        if drawn < u64::MAX - u64::MAX % CODES {
            return Ok(format!("{:08}", drawn % CODES));
        }
    }
}

pub fn request() -> Result<String> {
    request_in(Path::new(paths::STATE))
}

pub fn request_in(state: &Path) -> Result<String> {
    match asked() {
        Enrollment::Enrolled => bail!(Unsupported(
            "This computer already trusts Luft's key.".to_owned()
        )),
        Enrollment::Pending => {
            let request = Request::load_in(state).unwrap_or_default();
            match request.code.clone() {
                Some(code) => {
                    show_on_restart(&request);
                    startup::arrange()?;
                    Ok(code)
                }
                None => ask_again(request, state),
            }
        }
        Enrollment::None => ask_shim(Request::default(), state),
    }
}

fn revoke() -> Result<()> {
    Tool::new("mokutil").arg("--revoke-import").status()
}

fn ask_again(request: Request, state: &Path) -> Result<String> {
    revoke()?;
    ask_shim(request, state)
}

pub(super) fn hash_file(scratch: &Scratch, code: &str) -> Result<PathBuf> {
    let answers = Tool::new("mokutil")
        .arg("--generate-hash")
        .input(&Secret::from(format!("{code}\n{code}\n")))
        .output_bytes()
        .map(Secret::new)?;
    let hash = answers
        .text()
        .lines()
        .last()
        .context("mokutil made no hash of the one-time code")?;
    scratch.write("mok-hash", &Secret::from(format!("{hash}\n")))
}

pub(super) fn wait_longer_on_blue_screen() -> Result<()> {
    Tool::new("mokutil")
        .arg(format!("--timeout={BLUE_SCREEN_SECONDS}"))
        .status()
}

fn import(certificates: &[PathBuf], code: &str) -> Result<()> {
    let scratch = Scratch::empty()?;
    Tool::new("mokutil")
        .arg("--import")
        .args(certificates)
        .arg("--hash-file")
        .arg(hash_file(&scratch, code)?)
        .status()?;
    wait_longer_on_blue_screen()
}

fn ask_shim(mut request: Request, state: &Path) -> Result<String> {
    let code = match request.code.clone() {
        Some(code) => code,
        None => one_time_code()?,
    };
    import(&not_enrolled(), &code)?;
    request.code = Some(code.clone());
    request.save_in(state)?;
    show_on_restart(&request);
    startup::arrange()?;
    if enrollment() == Enrollment::Enrolled
        && let Err(error) = seal::link_for_next_key()
    {
        eprintln!(
            "Couldn't let the TPM unlock the disk for a start with Luft's next key: {error:#}"
        );
    }
    Ok(code)
}

fn missed(mut request: Request) -> Result<()> {
    request.count_miss();
    if request.missed < AUTOMATIC_ATTEMPTS {
        ask_shim(request, Path::new(paths::STATE)).map(drop)
    } else {
        request.code = None;
        request.save()?;
        startup::arrange()
    }
}

pub fn follow_up() -> Result<()> {
    if efi::secure_boot() != SecureBoot::On || !super::shipped() {
        return Ok(());
    }
    match (asked(), Request::load()) {
        (Enrollment::Enrolled, _) => Request::forget(),
        (Enrollment::None, request) if enrollment() == Enrollment::Enrolled => {
            if request.is_some() {
                Request::forget();
                show_on_restart(&Request::default());
            }
        }
        (Enrollment::Pending, Some(request)) => show_on_restart(&request),
        (Enrollment::Pending, None) => {
            ask_again(Request::default(), Path::new(paths::STATE)).map(drop)?
        }
        (Enrollment::None, Some(request)) if request.code.is_some() => missed(request)?,
        (Enrollment::None, Some(_)) => {}
        (Enrollment::None, None) => {
            ask_shim(Request::default(), Path::new(paths::STATE)).map(drop)?;
        }
    }
    Ok(())
}

/// Asks shim to also trust `certificate`, the key that signs the startup images of an image
/// this computer is about to switch to, and returns the code to confirm it with.
pub fn request_for_next_image(certificate: &Path) -> Result<String> {
    if asked() == Enrollment::Pending {
        revoke()?;
    }
    let code = one_time_code()?;
    import(&[certificate.to_owned()], &code)?;
    let mut request = Request::default();
    request.code = Some(code.clone());
    request.save()?;
    show_on_restart(&request);
    Ok(code)
}

pub fn cancel() -> Result<()> {
    if asked() == Enrollment::Pending {
        revoke()?;
    }
    Request::declined(AUTOMATIC_ATTEMPTS).save()?;
    show_on_restart(&Request::default());
    startup::arrange()
}

fn show_on_restart(request: &Request) {
    let notice = match &request.code {
        Some(code) => Tool::new("sushictl")
            .args(["notice", "key-enrollment", code])
            .args((request.missed > 0).then_some("--again")),
        None => Tool::new("sushictl").args(["notice", "clear"]),
    };
    let _ = notice.status();
}
