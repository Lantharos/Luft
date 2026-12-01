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
/// address newer ones come from. Each newer file has a higher serial.
#[derive(Clone, Debug, PartialEq)]
pub struct Enrollment {
    pub name: String,
    pub key: PublicKey,
    pub address: String,
    pub serial: u64,
    pub policy: Table,
    pub text: String,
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
    /// Reads a file only when `key` signed it.
    pub fn read(text: &str, key: &PublicKey) -> Result<Self, Error> {
        let signed = Signed::open(text)?;
        key.verify(&signed)?;
        let mut table = body(&signed)?;
        match table.remove(RELEASE) {
            Some(release) => Release::from(release).map(Self::Release),
            None => Enrollment::from(table, text)
                .map(|enrollment| Self::Enrollment(Box::new(enrollment))),
        }
    }
}

impl Enrollment {
    /// Reads an enrollment file signed by the key it names.
    pub fn read(text: &str) -> Result<Self, Error> {
        let signed = Signed::open(text)?;
        let enrollment = Self::from(body(&signed)?, text)?;
        enrollment.key.verify(&signed)?;
        Ok(enrollment)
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
        let policy = luft_policy::check(&toml::to_string(&table).map_err(unreadable)?)
            .map_err(Error::Policy)?;
        let name = policy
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
            policy,
            text: text.to_owned(),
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
    fn refuses_files_it_cant_trust() {
        let key = Key::generate();
        let text = Enrollment::sign(&key, ADDRESS, 1, POLICY);
        let other = Key::generate();
        let swapped = text.replace(&key.public().text(), &other.public().text());
        assert_eq!(Enrollment::read(&swapped), Err(Error::Tampered));
        assert_eq!(Document::read(&text, &other.public()), Err(Error::Tampered));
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
