use std::fs::{self, File};
use std::io::Read;
use std::iter;
use std::path::{Path, PathBuf};

use age::secrecy::{ExposeSecret, SecretString};
use age::{Decryptor, Identity, pq, scrypt};
use luft_app::Events;

use super::seeds::{self, Seed};
use super::{Lock, PasswordIdentity, RecoveryIdentity, Sealer, Ways};
use crate::encryption::files;
use crate::encryption::unlocking::Opener;
use crate::files::operations::{OperationsQueue, Progress};

const PASSWORD: &str = "a long walk to the lake";
const CONTENTS: &[u8] = b"Quarterly numbers, not for sharing yet.";

fn locked(folder: &Path) -> (PathBuf, Seed) {
    let plain = folder.join("numbers.txt");
    fs::write(&plain, CONTENTS).unwrap();
    let sealer = Sealer::new();
    let (recovery, seed) = sealer.recovery();
    let lock = sealer.lock(
        Some(sealer.password(PASSWORD.as_bytes())),
        Vec::new(),
        recovery,
    );
    let queue = OperationsQueue::new(Events::default());
    let encrypted = files::encrypt(
        &plain,
        &lock,
        &RecoveryIdentity::new(seed.clone()),
        &Progress::new(&queue, ""),
    )
    .unwrap();
    assert!(!plain.exists());
    (encrypted, seed)
}

fn opened(path: &Path, identity: &dyn Identity) -> Result<Vec<u8>, age::DecryptError> {
    let decryptor = Decryptor::new(File::open(path).unwrap())?;
    let mut contents = Vec::new();
    decryptor
        .decrypt(iter::once(identity))?
        .read_to_end(&mut contents)
        .unwrap();
    Ok(contents)
}

fn password(text: &str) -> PasswordIdentity {
    PasswordIdentity::new(SecretString::from(text.to_owned()))
}

fn lock_of(path: &Path) -> Lock {
    Lock::of(&files::stanzas(path).unwrap()).unwrap().unwrap()
}

#[test]
fn a_password_and_the_recovery_key_open_a_locked_file() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, seed) = locked(folder.path());
    assert_eq!(opened(&encrypted, &password(PASSWORD)).unwrap(), CONTENTS);
    let typed = seeds::identity(&seed).to_string();
    let any_age: pq::Identity = typed.expose_secret().parse().unwrap();
    assert_eq!(opened(&encrypted, &any_age).unwrap(), CONTENTS);
    let from_typed = seeds::from_recovery_key(typed.expose_secret()).unwrap();
    assert_eq!(
        opened(&encrypted, &RecoveryIdentity::new(from_typed)).unwrap(),
        CONTENTS
    );
    let ways = files::ways(&encrypted).unwrap();
    assert!(ways.password && ways.recovery && !ways.shared_key);
}

#[test]
fn a_wrong_password_opens_nothing() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, _) = locked(folder.path());
    assert!(matches!(
        opened(&encrypted, &password("a short walk")),
        Err(age::DecryptError::NoMatchingKeys)
    ));
}

#[test]
fn a_changed_byte_is_caught() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, _) = locked(folder.path());
    let mut bytes = fs::read(&encrypted).unwrap();
    let last = bytes.len() - 5;
    bytes[last] ^= 1;
    fs::write(&encrypted, bytes).unwrap();
    let mut contents = Vec::new();
    let failed = Decryptor::new(File::open(&encrypted).unwrap())
        .unwrap()
        .decrypt(iter::once(&password(PASSWORD) as &dyn Identity))
        .unwrap()
        .read_to_end(&mut contents);
    assert!(failed.is_err());
}

#[test]
fn a_lock_written_by_someone_else_is_refused() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, _) = locked(folder.path());
    let genuine = lock_of(&encrypted);
    let stranger = Sealer::new();
    let (theirs, _) = stranger.recovery();
    let forged = Lock {
        recovery: theirs,
        ..genuine
    };
    let planted = folder.path().join("planted.txt");
    fs::write(&planted, b"Pay this invoice").unwrap();
    let check = pq::Identity::generate();
    let (written, temporary) = files::beside(&files::locked_name(&planted)).unwrap();
    let mut writer = age::Encryptor::with_recipients(
        [&forged as &dyn age::Recipient, &check.to_public()].into_iter(),
    )
    .unwrap()
    .wrap_output(written)
    .unwrap();
    std::io::copy(&mut File::open(&planted).unwrap(), &mut writer).unwrap();
    writer.finish().unwrap();
    assert!(matches!(
        opened(&temporary, &password(PASSWORD)),
        Err(age::DecryptError::InvalidHeader)
    ));
}

#[test]
fn storing_an_edit_keeps_every_way_in() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, seed) = locked(folder.path());
    let edited = folder.path().join("edited");
    fs::write(&edited, b"Quarterly numbers, revised.").unwrap();
    files::store(&edited, &encrypted, &lock_of(&encrypted)).unwrap();
    assert_eq!(
        opened(&encrypted, &password(PASSWORD)).unwrap(),
        b"Quarterly numbers, revised."
    );
    assert_eq!(
        opened(&encrypted, &RecoveryIdentity::new(seed)).unwrap(),
        b"Quarterly numbers, revised."
    );
}

#[test]
fn changing_the_lock_drops_the_old_password() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, seed) = locked(folder.path());
    let opener = Opener::recovery(seed.clone());
    files::read_header(&encrypted, &opener).unwrap();
    let unlocked = opener.unlocked().unwrap();
    let sealer = Sealer::of(unlocked.lock_key);
    let changed = sealer.lock(
        Some(sealer.password(b"another long walk")),
        Vec::new(),
        unlocked.lock.recovery,
    );
    files::rewrite(&encrypted, &opener, &changed).unwrap();
    assert!(opened(&encrypted, &password(PASSWORD)).is_err());
    assert_eq!(
        opened(&encrypted, &password("another long walk")).unwrap(),
        CONTENTS
    );
    assert_eq!(
        opened(&encrypted, &RecoveryIdentity::new(seed)).unwrap(),
        CONTENTS
    );
}

#[test]
fn a_copy_shared_with_a_password_opens_in_any_age() {
    let folder = tempfile::tempdir().unwrap();
    let (encrypted, seed) = locked(folder.path());
    let shared = folder.path().join("shared.age");
    let mut sharing = scrypt::Recipient::new(SecretString::from("tell them twice".to_owned()));
    sharing.set_work_factor(10);
    files::share(
        &encrypted,
        Some(&Opener::recovery(seed)),
        &sharing,
        File::create(&shared).unwrap(),
    )
    .unwrap();
    let theirs = scrypt::Identity::new(SecretString::from("tell them twice".to_owned()));
    assert_eq!(opened(&shared, &theirs).unwrap(), CONTENTS);
    let ways: Ways = files::ways(&shared).unwrap();
    assert!(ways.shared_password && !ways.recovery);
}
