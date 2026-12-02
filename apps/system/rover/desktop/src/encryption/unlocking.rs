use age::secrecy::SecretString;
use age::{DecryptError, Identity, scrypt};
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;
use zeroize::Zeroizing;

use super::keys::KeyProblem;
use super::lock::{KeyIdentity, PasswordIdentity, RecoveryIdentity, Unlocked, seeds};
use crate::l10n::L10N;

const MOST_SHARED_WORK: u8 = 20;

/// How a person opens a locked file: what they typed, or the key they touch.
#[derive(Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Unlocking {
    Password { password: String },
    Key { pin: Option<String> },
    Recovery { key: String },
    Mine,
}

/// The identities an [`Unlocking`] opens files with.
pub struct Opener {
    kind: Kind,
    password: Option<PasswordIdentity>,
    key: Option<KeyIdentity>,
    recovery: Option<RecoveryIdentity>,
    others: Vec<Box<dyn Identity + Send>>,
}

#[derive(Clone, Copy)]
enum Kind {
    Password,
    Key,
    Recovery,
    Mine,
}

impl Opener {
    fn of(kind: Kind) -> Self {
        Self {
            kind,
            password: None,
            key: None,
            recovery: None,
            others: Vec::new(),
        }
    }

    pub async fn new(unlocking: Unlocking) -> Result<Self, String> {
        Ok(match unlocking {
            Unlocking::Password { password } => {
                let password = SecretString::from(password);
                let mut shared = scrypt::Identity::new(password.clone());
                shared.set_max_work_factor(MOST_SHARED_WORK);
                Self {
                    password: Some(PasswordIdentity::new(password)),
                    others: vec![Box::new(shared)],
                    ..Self::of(Kind::Password)
                }
            }
            Unlocking::Key { pin } => Self {
                key: Some(KeyIdentity::new(pin.map(SecretString::from))),
                ..Self::of(Kind::Key)
            },
            Unlocking::Recovery { key } => {
                let key = Zeroizing::new(key);
                let typed = Zeroizing::new(key.split_whitespace().collect::<String>());
                let seed = seeds::from_recovery_key(&typed)
                    .ok_or_else(|| t!(L10N, "rover-encryption-not-recovery-key"))?;
                Self::recovery(seed)
            }
            Unlocking::Mine => Self {
                others: vec![Box::new(super::identity::own().await?)],
                ..Self::of(Kind::Mine)
            },
        })
    }

    pub fn recovery(seed: seeds::Seed) -> Self {
        Self {
            recovery: Some(RecoveryIdentity::new(seed)),
            ..Self::of(Kind::Recovery)
        }
    }

    pub fn identities(&self) -> impl Iterator<Item = &dyn Identity> {
        let password = self
            .password
            .iter()
            .map(|identity| identity as &dyn Identity);
        let key = self.key.iter().map(|identity| identity as &dyn Identity);
        let recovery = self
            .recovery
            .iter()
            .map(|identity| identity as &dyn Identity);
        let others = self
            .others
            .iter()
            .map(|identity| identity.as_ref() as &dyn Identity);
        password.chain(key).chain(recovery).chain(others)
    }

    /// The lock that opened last, checked, with its lock key. None when what
    /// opened wasn't locked by Luft.
    pub fn unlocked(&self) -> Option<Unlocked> {
        [
            self.password.as_ref().map(|identity| &identity.unlocked),
            self.key.as_ref().map(|identity| &identity.unlocked),
            self.recovery.as_ref().map(|identity| &identity.unlocked),
        ]
        .into_iter()
        .flatten()
        .find_map(|unlocked| unlocked.borrow_mut().take())
    }

    /// What to tell a person whose file didn't open.
    pub fn refusal(&self, error: &DecryptError) -> String {
        match error {
            DecryptError::NoMatchingKeys => match self.kind {
                Kind::Password => t!(L10N, "rover-encryption-wrong-password"),
                Kind::Key => self
                    .key
                    .as_ref()
                    .and_then(KeyIdentity::problem)
                    .unwrap_or(KeyProblem::NoKey)
                    .message(),
                Kind::Recovery => t!(L10N, "rover-encryption-wrong-recovery-key"),
                Kind::Mine => t!(L10N, "rover-encryption-not-yours"),
            },
            DecryptError::ExcessiveWork { .. } => t!(L10N, "rover-encryption-too-slow"),
            _ => t!(L10N, "rover-encryption-damaged"),
        }
    }
}
