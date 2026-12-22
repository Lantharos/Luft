use luft_recovery_key::{WORDS, checks};
use serde::Deserialize;
use specta::Type;
use zeroize::Zeroize;

#[derive(Deserialize, Type)]
pub(super) struct Change {
    operation: String,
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

pub(super) async fn change(request: Change) -> Result<(), String> {
    let credentials = (
        request.authorization.as_str(),
        request.phrase.as_str(),
        request.password.as_str(),
    );
    luft_trust::call(
        &luft_trust::TRUST,
        "ManagePrivateHome",
        &(
            request.operation.as_str(),
            request.user.as_str(),
            credentials,
        ),
    )
    .await
}

pub(super) async fn check(mut recovery: super::RecoveryKey) -> Result<bool, String> {
    let words: Vec<_> = recovery.key.split(' ').take(WORDS + 1).collect();
    let valid = words.as_slice().try_into().is_ok_and(checks);
    recovery.key.zeroize();
    Ok(valid)
}
