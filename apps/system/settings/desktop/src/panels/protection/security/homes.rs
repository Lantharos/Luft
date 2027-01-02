use luft_recovery_key::{WORDS, checks};
use serde::{Deserialize, Serialize};
use zbus::Type;
use zeroize::Zeroize;

/// What may change about the private home of an account.
#[derive(Deserialize, Serialize, specta::Type, Type, Clone, Copy)]
#[serde(rename = "HomeOperation", rename_all = "kebab-case")]
#[zvariant(signature = "s")]
pub enum Operation {
    Create,
    Replace,
    Remove,
    Reseal,
    Request,
    Enable,
    Restore,
    Erase,
    Retire,
    Delete,
    Reset,
    Add,
    Fingerprint,
    ForgetFingerprint,
}

#[derive(Deserialize, specta::Type)]
#[serde(rename = "HomeChange")]
pub struct Change {
    operation: Operation,
    user: String,
    authorization: String,
    phrase: String,
    password: String,
}

impl Drop for Change {
    fn drop(&mut self) {
        self.authorization.zeroize();
        self.phrase.zeroize();
        self.password.zeroize();
    }
}

pub async fn change(request: Change) -> Result<(), String> {
    let credentials = (
        request.authorization.as_str(),
        request.phrase.as_str(),
        request.password.as_str(),
    );
    luft_trust::call(
        &luft_trust::TRUST,
        "ManagePrivateHome",
        &(request.operation, request.user.as_str(), credentials),
    )
    .await
}

/// Whether these words can be a recovery key.
pub fn check(mut key: String) -> bool {
    let words: Vec<_> = key.split(' ').take(WORDS + 1).collect();
    let valid = words.as_slice().try_into().is_ok_and(checks);
    key.zeroize();
    valid
}
