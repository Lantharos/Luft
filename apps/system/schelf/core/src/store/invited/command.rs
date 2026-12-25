use schelf_publish::client::{SignIn, Stored};
use serde_json::Value;

use super::session::{self, Account};

/// The app's sign-in to schelf.store, which the `schelf` command uses too.
pub struct Shared;

impl SignIn for Shared {
    fn stored(&self) -> Result<Option<Stored>, String> {
        let token = session::token()?;
        Ok(token
            .zip(session::account())
            .map(|(token, account)| Stored {
                token,
                login: account.email,
            }))
    }

    fn store(&self, token: &str, account: &Value) -> Result<(), String> {
        let account: Account =
            serde_json::from_value(account["user"].clone()).map_err(|error| error.to_string())?;
        super::signed_in(token, &account)
    }

    fn forget(&self) -> Result<(), String> {
        super::sign_out().map(drop)
    }
}
