use std::ffi::c_int;

use luft_sign_in_wire::{Admission, Secret, Session, exchange};

use super::{PAM_AUTH_ERR, PAM_CONV_ERR, PAM_SERVICE_ERR, handle::Handle, migration};

pub(super) fn apply(
    handle: &Handle,
    user: &str,
    password: &Secret,
    derived: Option<&Secret>,
) -> Result<Option<Secret>, c_int> {
    let mut phrase = None;
    for _ in 0..5 {
        let answer = exchange(Session::Configure {
            user: user.to_owned(),
            password: password.clone(),
            derived: derived.cloned(),
            phrase: phrase.clone(),
        })
        .map_err(|_| PAM_SERVICE_ERR)?;
        let message = match answer {
            Admission::Ready => return Ok(None),
            Admission::Machine => return phrase.map(Some).ok_or(PAM_SERVICE_ERR),
            Admission::CreateRecovery => {
                phrase = Some(
                    migration::save_personal_key(handle, migration::MANAGED)
                        .map_err(|_| PAM_CONV_ERR)?,
                );
                continue;
            }
            Admission::ConfirmRecovery => {
                handle.tell(
                    "Confirm your recovery key to require trusted startup for everyone.",
                    false,
                );
                phrase = Some(Secret::new(
                    handle
                        .ask("Trusted startup recovery key: ", false)
                        .ok_or(PAM_CONV_ERR)?,
                ));
                continue;
            }
            Admission::OtherAccounts => {
                "Everyone must save a recovery key before trusted startup can be enabled."
            }
            Admission::Administrator => "An administrator must sign in to enable trusted startup.",
            Admission::StartupUnavailable => {
                "Trusted startup is unavailable. Check Secure Boot and the TPM."
            }
            Admission::Denied => "That isn't your personal recovery key",
            _ => return Err(PAM_SERVICE_ERR),
        };
        handle.tell(message, true);
        return Err(PAM_AUTH_ERR);
    }
    Err(PAM_AUTH_ERR)
}
