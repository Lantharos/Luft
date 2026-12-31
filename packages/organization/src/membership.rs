use std::fs::{self, DirBuilder, File, OpenOptions};
use std::io::{ErrorKind, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use luft_policy::SECRETS;
use toml::{Table, Value};

use crate::Error;
use crate::document::{Computer, Document, Enrollment, Release};

const STATE: &str = "/var/lib/luft-organization";
const JOINED: &str = "enrollment.toml";
const LOCK: &str = "lock";
const PUBLIC: &str = "90-organization.toml";
const PRIVATE: &str = "91-organization-private.toml";

/// Where a computer keeps its organization: the enrollment file it joined with, holding the
/// pinned key and serial, and the policy folder the organization's policy goes to.
#[derive(Clone, Debug)]
pub struct Root {
    pub state: PathBuf,
    pub policy: PathBuf,
}

impl Root {
    pub fn system() -> Self {
        Self {
            state: PathBuf::from(STATE),
            policy: PathBuf::from(luft_policy::LOCAL),
        }
    }

    /// The files joining writes, for labelling them in a system that isn't running yet.
    pub fn files(&self) -> Vec<PathBuf> {
        vec![
            self.state.clone(),
            self.policy.clone(),
            self.policy.join(PUBLIC),
            self.policy.join(PRIVATE),
        ]
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Updated {
    Joined,
    Changed,
    Rotated,
    Unchanged,
    Left,
}

pub struct Membership {
    root: Root,
}

fn holds_secret(value: &Value) -> bool {
    match value {
        Value::Table(table) => table
            .iter()
            .any(|(key, value)| SECRETS.contains(&key.as_str()) || holds_secret(value)),
        Value::Array(values) => values.iter().any(holds_secret),
        _ => false,
    }
}

/// The policy anyone may read, and the sections holding secrets, which only root may.
fn split(policy: &Table) -> (Table, Table) {
    policy
        .iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .partition(|(_, value)| !holds_secret(value))
}

fn replace(path: &Path, text: &str, mode: u32) -> Result<(), Error> {
    let name = path
        .file_name()
        .expect("organization files have names")
        .to_string_lossy();
    let staged = path.with_file_name(format!(".{name}.new"));
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(mode)
        .open(&staged)?;
    file.write_all(text.as_bytes())?;
    file.sync_all()?;
    fs::rename(&staged, path)?;
    Ok(())
}

/// Whether a computer that pinned `current`'s key takes `newer`: signed by that key, or a
/// rotation that key signed.
fn trusts(current: &Enrollment, newer: &Enrollment) -> bool {
    newer.key == current.key || newer.endorsed_by(&current.key)
}

fn remove(path: &Path) -> Result<(), Error> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

fn write_policy(path: &Path, policy: &Table, mode: u32) -> Result<(), Error> {
    if policy.is_empty() {
        return remove(path);
    }
    let text = toml::to_string(policy).map_err(|error| Error::Io(error.to_string()))?;
    replace(path, &text, mode)
}

impl Membership {
    pub fn at(root: Root) -> Self {
        Self { root }
    }

    pub fn system() -> Self {
        Self::at(Root::system())
    }

    fn joined(&self) -> PathBuf {
        self.root.state.join(JOINED)
    }

    /// The organization this computer belongs to, as its last enrollment file says.
    pub fn current(&self) -> Option<Enrollment> {
        let text = fs::read_to_string(self.joined()).ok()?;
        Enrollment::open(&text)
            .inspect_err(|error| {
                eprintln!("The organization this computer joined can't be read: {error}")
            })
            .ok()
    }

    fn lock(&self) -> Result<File, Error> {
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&self.root.state)?;
        let lock = File::create(self.root.state.join(LOCK))?;
        lock.lock()?;
        Ok(lock)
    }

    /// Joins the organization of an enrollment file, pinning its key. On a computer that
    /// already belongs to it, this is an update.
    pub fn join(&self, enrollment: Enrollment) -> Result<Updated, Error> {
        let _lock = self.lock()?;
        match self.current() {
            None => {
                self.apply(&enrollment)?;
                Ok(Updated::Joined)
            }
            Some(current) if trusts(&current, &enrollment) => self.replace(&current, enrollment),
            Some(current) => Err(Error::OtherOrganization(current.name)),
        }
    }

    fn signed_by_current(&self, text: &str) -> Result<(Enrollment, Document), Error> {
        let current = self.current().ok_or(Error::NotMember)?;
        let document = Document::read(text, &current.key).map_err(|error| match error {
            Error::Tampered if Enrollment::open(text) != Err(Error::Tampered) => {
                Error::OtherKey(current.name.clone())
            }
            error => error,
        })?;
        Ok((current, document))
    }

    /// Takes a file fetched from the organization or handed to the computer: a newer
    /// enrollment file, a rotation to a new key, or a release for this computer.
    pub fn update(&self, text: &str, computer: &str) -> Result<Updated, Error> {
        let _lock = self.lock()?;
        match self.signed_by_current(text)? {
            (current, Document::Enrollment(enrollment)) if trusts(&current, &enrollment) => {
                self.replace(&current, *enrollment)
            }
            (current, Document::Enrollment(_)) => Err(Error::OtherKey(current.name)),
            (current, Document::Release(release)) => self.release(&current, &release, computer),
        }
    }

    /// Leaves with a release file the organization signed.
    pub fn leave(&self, text: &str, computer: &str) -> Result<(), Error> {
        let _lock = self.lock()?;
        match self.signed_by_current(text)? {
            (current, Document::Release(release)) => {
                self.release(&current, &release, computer).map(|_| ())
            }
            _ => Err(Error::NotRelease),
        }
    }

    fn release(
        &self,
        current: &Enrollment,
        release: &Release,
        computer: &str,
    ) -> Result<Updated, Error> {
        if release.serial <= current.serial {
            return Err(Error::Older);
        }
        if let Computer::One(id) = &release.computer
            && id != computer
        {
            return Err(Error::OtherComputer);
        }
        self.forget()?;
        Ok(Updated::Left)
    }

    fn replace(&self, current: &Enrollment, newer: Enrollment) -> Result<Updated, Error> {
        if newer.serial == current.serial && newer.text == current.text {
            return Ok(Updated::Unchanged);
        }
        if newer.serial <= current.serial {
            return Err(Error::Older);
        }
        let newer = newer.without_mistakes()?;
        self.apply(&newer)?;
        Ok(if newer.key == current.key {
            Updated::Changed
        } else {
            Updated::Rotated
        })
    }

    fn apply(&self, enrollment: &Enrollment) -> Result<(), Error> {
        let (public, private) = split(&enrollment.policy);
        fs::create_dir_all(&self.root.policy)?;
        write_policy(&self.root.policy.join(PRIVATE), &private, 0o600)?;
        write_policy(&self.root.policy.join(PUBLIC), &public, 0o644)?;
        replace(&self.joined(), &enrollment.text, 0o600)
    }

    fn forget(&self) -> Result<(), Error> {
        remove(&self.root.policy.join(PUBLIC))?;
        remove(&self.root.policy.join(PRIVATE))?;
        remove(&self.joined())
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use luft_policy::Policy;
    use tempfile::TempDir;

    use super::*;
    use crate::signed::Key;

    const ADDRESS: &str = "https://acme.example/.well-known/luft/enrollment";
    const POLICY: &str = "[organization]\nname = \"Acme\"\n\n[[network.wifi]]\nname = \"Acme\"\npassword = \"secret\"\n\n[screen-lock]\nenabled = true\n";
    const COMPUTER: &str = "3f9a";

    fn membership(folder: &TempDir) -> Membership {
        Membership::at(Root {
            state: folder.path().join("state"),
            policy: folder.path().join("policy.d"),
        })
    }

    fn signed(key: &Key, serial: u64, policy: &str) -> Enrollment {
        Enrollment::read(&Enrollment::sign(key, ADDRESS, serial, policy)).unwrap()
    }

    #[test]
    fn joins_keeps_secrets_to_root_and_takes_only_newer_policy() {
        let folder = TempDir::new().unwrap();
        let membership = membership(&folder);
        let key = Key::generate();
        let same = Enrollment::sign(&key, ADDRESS, 5, POLICY);
        assert_eq!(
            membership.join(Enrollment::read(&same).unwrap()),
            Ok(Updated::Joined)
        );
        let policy = Policy::from_folders(&[&folder.path().join("policy.d")]);
        assert_eq!(policy.organization.name.as_deref(), Some("Acme"));
        assert_eq!(policy.network.wifi[0].password.as_deref(), Some("secret"));
        let private = folder.path().join("policy.d").join(PRIVATE);
        assert_eq!(
            fs::metadata(&private).unwrap().permissions().mode() & 0o777,
            0o600
        );
        assert!(
            !fs::read_to_string(folder.path().join("policy.d").join(PUBLIC))
                .unwrap()
                .contains("secret")
        );

        assert_eq!(membership.update(&same, COMPUTER), Ok(Updated::Unchanged));
        let older = Enrollment::sign(&key, ADDRESS, 4, "[organization]\nname = \"Acme\"\n");
        assert_eq!(membership.update(&older, COMPUTER), Err(Error::Older));
        let newer = Enrollment::sign(&key, ADDRESS, 6, "[organization]\nname = \"Acme\"\n");
        assert_eq!(membership.update(&newer, COMPUTER), Ok(Updated::Changed));
        assert!(!private.exists());
        let tampered =
            Enrollment::sign(&key, ADDRESS, 9, POLICY).replace("enabled = true", "enabled = false");
        assert_eq!(membership.update(&tampered, COMPUTER), Err(Error::Tampered));
        assert_eq!(membership.update(POLICY, COMPUTER), Err(Error::Unsigned));
        assert_eq!(membership.current().unwrap().serial, 6);

        let stranger = Key::generate();
        assert_eq!(
            membership.join(signed(&stranger, 50, POLICY)),
            Err(Error::OtherOrganization("Acme".to_owned()))
        );
        assert_eq!(
            membership.update(&Enrollment::sign(&stranger, ADDRESS, 50, POLICY), COMPUTER),
            Err(Error::OtherKey("Acme".to_owned()))
        );
    }

    #[test]
    fn mistakes_in_the_pinned_policy_dont_cut_a_computer_off() {
        let folder = TempDir::new().unwrap();
        let membership = membership(&folder);
        let key = Key::generate();
        let mistaken =
            |serial| Enrollment::sign(&key, ADDRESS, serial, &format!("{POLICY}screen-of = 60\n"));
        let pinned = mistaken(5);
        membership.join(Enrollment::open(&pinned).unwrap()).unwrap();
        let policy = Policy::from_folders(&[&folder.path().join("policy.d")]);
        assert_eq!(policy.screen_lock.enabled, Some(true));
        assert_eq!(membership.update(&pinned, COMPUTER), Ok(Updated::Unchanged));
        assert!(matches!(
            membership.update(&mistaken(6), COMPUTER),
            Err(Error::Policy(_))
        ));
        assert_eq!(
            membership.update(&Enrollment::sign(&key, ADDRESS, 7, POLICY), COMPUTER),
            Ok(Updated::Changed)
        );
    }

    #[test]
    fn a_rotation_the_pinned_key_signed_pins_the_new_key() {
        let folder = TempDir::new().unwrap();
        let membership = membership(&folder);
        let old = Key::generate();
        let new = Key::generate();
        membership.join(signed(&old, 5, POLICY)).unwrap();
        let rotation = old.sign(&Enrollment::sign(&new, ADDRESS, 6, POLICY));
        assert_eq!(membership.update(&rotation, COMPUTER), Ok(Updated::Rotated));
        assert_eq!(membership.current().unwrap().key, new.public());
        assert_eq!(
            membership.update(&rotation, COMPUTER),
            Ok(Updated::Unchanged)
        );
        assert_eq!(
            membership.update(&Enrollment::sign(&old, ADDRESS, 7, POLICY), COMPUTER),
            Err(Error::OtherKey("Acme".to_owned()))
        );
        let release = Release {
            computer: Computer::Every,
            serial: 7,
        };
        assert_eq!(
            membership.leave(&release.sign(&old), COMPUTER),
            Err(Error::OtherKey("Acme".to_owned()))
        );
        assert_eq!(
            membership.update(&Enrollment::sign(&new, ADDRESS, 7, POLICY), COMPUTER),
            Ok(Updated::Changed)
        );
        assert_eq!(membership.update(&rotation, COMPUTER), Err(Error::Older));

        let stranger = Key::generate();
        let foreign = stranger.sign(&Enrollment::sign(&Key::generate(), ADDRESS, 9, POLICY));
        assert_eq!(
            membership.update(&foreign, COMPUTER),
            Err(Error::OtherKey("Acme".to_owned()))
        );
        assert_eq!(
            membership.leave(&old.sign(&release.sign(&new)), COMPUTER),
            Err(Error::Older)
        );
    }

    #[test]
    fn leaves_only_with_a_newer_release_for_this_computer() {
        let folder = TempDir::new().unwrap();
        let membership = membership(&folder);
        let key = Key::generate();
        membership.join(signed(&key, 5, POLICY)).unwrap();
        let release = |computer: Computer, serial| Release { computer, serial }.sign(&key);
        assert_eq!(
            membership.leave(&release(Computer::One("other".to_owned()), 6), COMPUTER),
            Err(Error::OtherComputer)
        );
        assert_eq!(
            membership.leave(&release(Computer::Every, 5), COMPUTER),
            Err(Error::Older)
        );
        assert_eq!(
            membership.leave(
                &Release {
                    computer: Computer::Every,
                    serial: 6
                }
                .sign(&Key::generate()),
                COMPUTER
            ),
            Err(Error::OtherKey("Acme".to_owned()))
        );
        assert_eq!(
            membership.leave(&release(Computer::One(COMPUTER.to_owned()), 6), COMPUTER),
            Ok(())
        );
        assert!(membership.current().is_none());
        assert_eq!(
            Policy::from_folders(&[&folder.path().join("policy.d")]),
            Policy::default()
        );
        assert_eq!(
            membership.leave(&release(Computer::Every, 7), COMPUTER),
            Err(Error::NotMember)
        );
    }
}
