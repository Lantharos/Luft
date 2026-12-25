use std::ffi::c_int;

use luft_sign_in_wire::Secret;
use zeroize::Zeroizing;

use super::handle::Handle;
use super::{PAM_AUTH_ERR, PAM_CONV_ERR, PAM_SERVICE_ERR};

const CONFIRM: &str = "Confirm personal recovery key: ";
pub(super) const CHECK: &str = "Check personal recovery key: ";

/// Has someone write down a new personal recovery key for `purpose` and type
/// their copy.
pub(super) fn save(handle: &Handle, purpose: &str) -> Result<Secret, c_int> {
    let words = Zeroizing::new(luft_recovery_key::generate().map_err(|_| PAM_SERVICE_ERR)?);
    let question = Zeroizing::new(format!(
        "{purpose}:save:{}",
        std::str::from_utf8(&words).map_err(|_| PAM_SERVICE_ERR)?
    ));
    if handle.ask(&question, true).ok_or(PAM_CONV_ERR)? != b"continue" {
        return Err(PAM_CONV_ERR);
    }
    let mut prompt = CONFIRM;
    for _ in 0..5 {
        let answer = Zeroizing::new(handle.ask(prompt, false).ok_or(PAM_CONV_ERR)?);
        if let luft_recovery_key::Reading::Key(typed) = luft_recovery_key::read(&answer)
            && Zeroizing::new(typed) == words
        {
            return Ok(Secret::new(words.to_vec()));
        }
        prompt = CHECK;
    }
    Err(PAM_AUTH_ERR)
}
