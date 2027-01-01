use luft_i18n::t;
use serde::Deserialize;

use super::{Answer, answer};
use crate::actions::encryption;
use crate::actions::formatting::Format;
use crate::actions::guard::Guard;
use crate::actions::hold;
use crate::l10n::L10N;
use crate::trust::drives;

#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    Unlock {
        block: String,
        passphrase: Option<String>,
        remember: bool,
    },
    Lock {
        block: String,
    },
    ChangePassphrase {
        block: String,
        current: String,
        next: String,
    },
    Remembered {
        block: String,
    },
    Forget {
        block: String,
    },
    Check {
        block: String,
    },
    NewKey,
    TurnOn {
        block: String,
        recovery_key: String,
        passphrase: String,
        auto_unlock: bool,
    },
    Format {
        block: String,
        format: Format,
        recovery_key: String,
        auto_unlock: bool,
    },
    TurnOff {
        block: String,
        unlock: String,
    },
    Unlocking {
        block: String,
        unlock: String,
        recovery_key: String,
        auto_unlock: bool,
    },
    Pause {
        uuid: String,
    },
    Resume {
        uuid: String,
        unlock: String,
    },
    ShowKey {
        uuid: String,
    },
    SaveKey {
        key: String,
        name: String,
    },
    PrintKey {
        key: String,
        name: String,
    },
}

pub async fn carry_out(request: Request) -> Answer {
    match request {
        Request::Unlock {
            block,
            passphrase,
            remember,
        } => answer(encryption::unlock(&block, passphrase.as_deref(), remember).await?),
        Request::Lock { block } => answer(encryption::lock(&block).await?),
        Request::ChangePassphrase {
            block,
            current,
            next,
        } => answer(encryption::change_passphrase(&block, &current, &next).await?),
        Request::Remembered { block } => answer(encryption::is_remembered(&block).await),
        Request::Forget { block } => {
            encryption::stop_remembering(&block).await;
            answer(())
        }
        Request::Check { block } => answer(drives::check(&block).await?),
        Request::NewKey => answer(drives::recovery_key().await?),
        Request::TurnOn {
            block,
            recovery_key,
            passphrase,
            auto_unlock,
        } => answer(drives::encrypt(&block, &recovery_key, &passphrase, auto_unlock).await?),
        Request::Format {
            block,
            format,
            recovery_key,
            auto_unlock,
        } => {
            Guard::erasable(&block).await?;
            answer(
                hold::during(
                    &t!(L10N, "disks-hold-formatting"),
                    drives::format(&block, format, &recovery_key, auto_unlock),
                )
                .await?,
            )
        }
        Request::TurnOff { block, unlock } => answer(drives::decrypt(&block, &unlock).await?),
        Request::Unlocking {
            block,
            unlock,
            recovery_key,
            auto_unlock,
        } => answer(drives::set_up_unlocking(&block, &unlock, &recovery_key, auto_unlock).await?),
        Request::Pause { uuid } => answer(drives::pause(&uuid).await?),
        Request::Resume { uuid, unlock } => answer(drives::resume(&uuid, &unlock).await?),
        Request::ShowKey { uuid } => answer(drives::show_recovery_key(&uuid).await?),
        Request::SaveKey { key, name } => answer(drives::save_key(&key, &name).await?),
        Request::PrintKey { key, name } => answer(drives::print_key(&key, &name).await?),
    }
}
