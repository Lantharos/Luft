use luft_policy::Policy;
use serde::{Deserialize, Serialize};
use toml::{Table, Value};

use crate::Error;
use crate::signed::{Key, PublicKey, Signed};

const ENROLLMENT: &str = "enrollment";
const RELEASE: &str = "release";
const EVERY_COMPUTER: &str = "all";

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case", deny_unknown_fields)]
struct Header {
    key: String,
    address: String,
    serial: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "kebab-case", deny_unknown_fields)]
struct ReleaseHeader {
    computer: String,
    serial: u64,
}

/// An organization's enrollment file: its name and policy, the key that signed it and the
/// address newer ones come from. Each newer file has a higher serial. A rotation is such a
/// file signed again, as a whole, by the key it replaces, which `endorsement` keeps.
#[derive(Clone, Debug, PartialEq)]
pub struct Enrollment {
    pub name: String,
    pub key: PublicKey,
    pub address: String,
    pub serial: u64,
    pub policy: Table,
    pub text: String,
    /// What Luft leaves out of the policy, and why.
    pub mistakes: Vec<String>,
    endorsement: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Computer {
    Every,
    One(String),
}

/// Lets computers leave the organization that signed it: one of them, or all.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Release {
    pub computer: Computer,
    pub serial: u64,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Document {
    Enrollment(Box<Enrollment>),
    Release(Release),
}

fn unreadable(error: impl std::fmt::Display) -> Error {
    Error::Unreadable(error.to_string().trim_end().to_owned())
}

fn body(signed: &Signed) -> Result<Table, Error> {
    signed.body.parse().map_err(unreadable)
}

impl Document {
    /// Reads a release only when `key` signed it, directly or by signing it again, and an
    /// enrollment file when the key it names signed it, leaving whether to trust that key to
    /// the caller. An enrollment file's policy may have mistakes.
    pub fn read(text: &str, key: &PublicKey) -> Result<Self, Error> {
        let signed = Signed::open(text)?;
        match body(&signed)?.remove(RELEASE) {
            Some(release) => {
                key.verify(&signed).or_else(|error| {
                    Signed::open(signed.body)
                        .and_then(|inner| key.verify(&inner))
                        .map_err(|_| error)
                })?;
                Release::from(release).map(Self::Release)
            }
            None => Enrollment::open(text).map(|enrollment| Self::Enrollment(Box::new(enrollment))),
        }
    }
}

impl Enrollment {
    /// Reads an enrollment file handed to this computer, refusing one whose policy has mistakes.
    pub fn read(text: &str) -> Result<Self, Error> {
        Self::open(text)?.without_mistakes()
    }

    /// Reads an enrollment file signed by the key it names, or a rotation that carries one,
    /// leaving mistakes out of its policy.
    pub fn open(text: &str) -> Result<Self, Error> {
        let signed = Signed::open(text)?;
        let carried =
            Signed::open(signed.body).and_then(|inner| Self::signed_by_its_key(inner, signed.body));
        if let Ok(carried) = carried {
            return Ok(Self {
                endorsement: Some(text.to_owned()),
                ..carried
            });
        }
        Self::signed_by_its_key(signed, text)
    }

    fn signed_by_its_key(signed: Signed, text: &str) -> Result<Self, Error> {
        let enrollment = Self::from(body(&signed)?, text)?;
        enrollment.key.verify(&signed)?;
        Ok(enrollment)
    }

    pub(crate) fn without_mistakes(self) -> Result<Self, Error> {
        if self.mistakes.is_empty() {
            Ok(self)
        } else {
            Err(Error::Policy(self.mistakes))
        }
    }

    /// Whether `key` signed this file again, handing its computers over to the key it names.
    pub fn endorsed_by(&self, key: &PublicKey) -> bool {
        self.endorsement
            .as_deref()
            .is_some_and(|text| Signed::open(text).is_ok_and(|signed| key.verify(&signed).is_ok()))
    }

    fn from(mut table: Table, text: &str) -> Result<Self, Error> {
        let header: Header = table
            .remove(ENROLLMENT)
            .ok_or(Error::NotEnrollment)?
            .try_into()
            .map_err(unreadable)?;
        let key = PublicKey::read(&header.key).ok_or(Error::NotEnrollment)?;
        if !header.address.starts_with("https://") || header.address.contains(char::is_whitespace) {
            return Err(Error::Address(header.address));
        }
        let mistakes = luft_policy::leave_out_mistakes(&mut table);
        let name = table
            .get("organization")
            .and_then(|organization| organization.get("name"))
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .ok_or(Error::Unnamed)?
            .to_owned();
        Ok(Self {
            name,
            key,
            address: header.address,
            serial: header.serial,
            policy: table,
            text: text.to_owned(),
            mistakes,
            endorsement: None,
        })
    }

    /// Signs `policy`, a policy file's text that names the organization, into an enrollment file.
    pub fn sign(key: &Key, address: &str, serial: u64, policy: &str) -> String {
        key.sign(&format!(
            "[{ENROLLMENT}]\nkey = \"{}\"\naddress = {}\nserial = {serial}\n\n{policy}",
            key.public().text(),
            Value::from(address),
        ))
    }

    pub fn decided(&self) -> Policy {
        Value::Table(self.policy.clone())
            .try_into()
            .expect("an enrollment's policy was checked when it was read")
    }
}

impl Release {
    fn from(value: Value) -> Result<Self, Error> {
        let header: ReleaseHeader = value.try_into().map_err(|_| Error::NotRelease)?;
        let computer = match header.computer.as_str() {
            EVERY_COMPUTER => Computer::Every,
            one => Computer::One(one.to_owned()),
        };
        Ok(Self {
            computer,
            serial: header.serial,
        })
    }

    pub fn sign(&self, key: &Key) -> String {
        let computer = match &self.computer {
            Computer::Every => EVERY_COMPUTER.to_owned(),
            Computer::One(id) => id.clone(),
        };
        let header = ReleaseHeader {
            computer,
            serial: self.serial,
        };
        let body = Table::from_iter([(
            RELEASE.to_owned(),
            Value::try_from(header).expect("a release serializes"),
        )]);
        key.sign(&toml::to_string(&body).expect("a release serializes"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const POLICY: &str = "[organization]\nname = \"Acme\"\n\n[screen-lock]\nenabled = true\n";
    const ADDRESS: &str = "https://acme.example/.well-known/luft/enrollment";

    #[test]
    fn reads_what_it_signs() {
        let key = Key::generate();
        let text = Enrollment::sign(&key, ADDRESS, 7, POLICY);
        let enrollment = Enrollment::read(&text).unwrap();
        assert_eq!(enrollment.name, "Acme");
        assert_eq!(enrollment.key, key.public());
        assert_eq!(enrollment.address, ADDRESS);
        assert_eq!(enrollment.serial, 7);
        assert_eq!(enrollment.decided().screen_lock.enabled, Some(true));
        assert!(!enrollment.policy.contains_key(ENROLLMENT));
        assert_eq!(
            Document::read(&text, &key.public()),
            Ok(Document::Enrollment(Box::new(enrollment)))
        );
        let release = Release {
            computer: Computer::One("3f9a".to_owned()),
            serial: 8,
        };
        assert_eq!(
            Document::read(&release.sign(&key), &key.public()),
            Ok(Document::Release(release))
        );
    }

    #[test]
    fn a_rotation_carries_the_new_enrollment_and_who_signed_it_again() {
        let old = Key::generate();
        let new = Key::generate();
        let carried = Enrollment::sign(&new, ADDRESS, 8, POLICY);
        let rotation = Enrollment::read(&old.sign(&carried)).unwrap();
        assert_eq!(rotation.key, new.public());
        assert_eq!(rotation.text, carried);
        assert!(rotation.endorsed_by(&old.public()));
        assert!(!rotation.endorsed_by(&Key::generate().public()));
        assert!(
            !Enrollment::read(&carried)
                .unwrap()
                .endorsed_by(&new.public())
        );
        let changed = old.sign(&carried.replace("enabled = true", "enabled = false"));
        assert_eq!(Enrollment::read(&changed), Err(Error::Tampered));
    }

    #[test]
    fn refuses_files_it_cant_trust() {
        let key = Key::generate();
        let text = Enrollment::sign(&key, ADDRESS, 1, POLICY);
        let other = Key::generate();
        let swapped = text.replace(&key.public().text(), &other.public().text());
        assert_eq!(Enrollment::read(&swapped), Err(Error::Tampered));
        let release = Release {
            computer: Computer::Every,
            serial: 2,
        };
        assert_eq!(
            Document::read(&release.sign(&key), &other.public()),
            Err(Error::Tampered)
        );
        assert_eq!(
            Enrollment::read(&Enrollment::sign(
                &key,
                ADDRESS,
                1,
                "[screen-lock]\nenabled = true\n"
            )),
            Err(Error::Unnamed)
        );
        assert!(matches!(
            Enrollment::read(&Enrollment::sign(
                &key,
                ADDRESS,
                1,
                "[organization]\nname = \"Acme\"\n[screen-lock]\nscreen-of = 1\n"
            )),
            Err(Error::Policy(_))
        ));
        assert!(matches!(
            Enrollment::read(&Enrollment::sign(
                &key,
                "http://acme.example/luft",
                1,
                POLICY
            )),
            Err(Error::Address(_))
        ));
    }
}
