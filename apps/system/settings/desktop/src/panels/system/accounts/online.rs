use luft_accounts::client::{self, Refused};
use luft_accounts::types::{Account, Drive};
use luft_app::launch;
use luft_i18n::t;
use serde::{Deserialize, Serialize};

use crate::L10N;

#[derive(Serialize)]
pub struct AccountsSnapshot {
    accounts: Vec<Account>,
    drives: Vec<Drive>,
}

#[derive(Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum OnlineAccounts {
    Ready { snapshot: AccountsSnapshot },
    NotInstalled,
    Refused,
    Failed { error: String },
}

impl From<Refused> for OnlineAccounts {
    fn from(refused: Refused) -> Self {
        match refused.kind.as_deref() {
            Some("ServiceUnknown") => Self::NotInstalled,
            Some("NotAuthorized") => Self::Refused,
            _ => Self::Failed {
                error: refused.message,
            },
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountRemoval {
    account: String,
    discard_unsynced: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Removal {
    Removed,
    MayLoseFiles,
}

pub async fn remove(
    AccountRemoval {
        account,
        discard_unsynced,
    }: AccountRemoval,
) -> Result<Removal, String> {
    match client::remove_account(&account, discard_unsynced).await {
        Ok(()) => Ok(Removal::Removed),
        Err(refused) if matches!(refused.kind.as_deref(), Some("Unsynced" | "Offline")) => {
            Ok(Removal::MayLoseFiles)
        }
        Err(refused) => Err(refused.message),
    }
}

#[derive(Deserialize)]
pub struct Address {
    url: String,
    token: Option<String>,
}

pub async fn snapshot() -> Result<AccountsSnapshot, OnlineAccounts> {
    Ok(AccountsSnapshot {
        accounts: client::accounts().await?,
        drives: client::drives()
            .await
            .map_err(|error| OnlineAccounts::Failed { error })?,
    })
}

pub fn open(Address { url, token }: Address) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err(t!(L10N, "desktop-accounts-not-web-address"));
    }
    launch::open(&url, token.as_deref()).map_err(|error| error.to_string())
}
