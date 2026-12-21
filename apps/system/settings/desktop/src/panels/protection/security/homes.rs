use luft_recovery_key::{WORDS, checks};
use serde::Deserialize;
use specta::Type;

#[derive(Deserialize, Type)]
pub(super) struct Change {
    operation: String,
    user: String,
    authorization: String,
    phrase: String,
    password: String,
}

pub(super) async fn change(request: Change) -> Result<(), String> {
    let credentials = (request.authorization, request.phrase, request.password);
    luft_trust::call(
        &luft_trust::TRUST,
        "ManagePrivateHome",
        &(request.operation, request.user, credentials),
    )
    .await
}

pub(super) async fn check(super::RecoveryKey { key }: super::RecoveryKey) -> Result<bool, String> {
    let words: Vec<_> = key.split(' ').take(WORDS + 1).collect();
    Ok(words.as_slice().try_into().is_ok_and(checks))
}
