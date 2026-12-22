use std::ops::Deref;

use anyhow::{Result, ensure};
use hkdf::Hkdf;
use sha2::Sha256;

use crate::system::host::uuid;
use crate::system::secrets::{passbox, secret::Secret};

pub struct SlotKey(Secret);

impl SlotKey {
    pub(crate) fn from_secret(secret: Secret) -> Result<Self> {
        ensure!(secret.bytes().len() == 32, "Invalid slot key");
        Ok(Self(secret))
    }
}

impl Deref for SlotKey {
    type Target = Secret;

    fn deref(&self) -> &Secret {
        &self.0
    }
}

pub struct DiskKeys {
    pub machine: SlotKey,
    pub home: SlotKey,
}

fn expand(account: &str, source: &Secret, purpose: &str) -> Secret {
    let mut output = vec![0; 32];
    let info = format!("com.lantharos.Luft/account-v2/{purpose}");
    Hkdf::<Sha256>::new(Some(account.as_bytes()), source.bytes())
        .expand(info.as_bytes(), &mut output)
        .expect("32 bytes fits HKDF-SHA256");
    Secret::new(output)
}

impl DiskKeys {
    pub fn password(account: &str, password: &Secret) -> Result<Self> {
        ensure!(
            uuid::is_uuid(account) && !password.is_empty(),
            "Missing account or password"
        );
        let root = passbox::account_key(password, account.as_bytes())?;
        Self::from_seed(account, &root, "password")
    }

    pub fn recovery_seed(account: &str, canonical: &Secret) -> Secret {
        expand(account, canonical, "personal-recovery")
    }

    pub fn from_seed(account: &str, seed: &Secret, purpose: &str) -> Result<Self> {
        ensure!(
            uuid::is_uuid(account) && seed.bytes().len() == 32,
            "Invalid disk credential"
        );
        Ok(Self {
            machine: SlotKey(expand(account, seed, &format!("{purpose}/machine"))),
            home: SlotKey(expand(account, seed, &format!("{purpose}/home"))),
        })
    }
}
