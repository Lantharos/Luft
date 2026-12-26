use anyhow::{Result, anyhow, bail};
use luft_accounts::types::{Answer, Phone, Provider, Step};
use luft_i18n::t;
use serde_json::{Map, Value, json};
use zeroize::Zeroizing;

use super::Flow;
use crate::L10N;
use crate::accounts::{self, NewAccount};
use crate::bus::Error;
use crate::rclone::Question;
use crate::store::Secret;

const BACKEND: &str = "iclouddrive";
const DEVICE_CODE: &str = "config_2fa";
const TEXTED_CODE: &str = "config_2fa_sms";
const PHONE: &str = "config_2fa_phone";
const ASK_FOR_TEXT: &str = "sms";
const WAITING_FOR_APPROVAL: &str = "waiting for device approval";
const TEXTED_TO: &str = " sent to ";

pub async fn run(flow: &mut Flow) -> Result<String> {
    let (apple_id, password) = identity(flow).await?;
    let mut secret = {
        let remote = flow.hub.rclone.temporary(format!("signin{}", flow.session));
        converse(flow, &remote.name, &apple_id, &password).await?
    };
    if let Some(account) = &flow.account
        && let Some(Secret::Apple {
            calendar_password: Some(saved),
            ..
        }) = flow.hub.keyring.load(account).await?
        && let Secret::Apple {
            calendar_password, ..
        } = &mut secret
    {
        *calendar_password = Some(saved);
    }
    accounts::add(
        &flow.hub,
        NewAccount {
            provider: Provider::Icloud,
            user: apple_id.to_lowercase(),
            server: None,
            options: Default::default(),
            secret,
            services: flow.services.clone(),
        },
        flow.account.clone(),
    )
    .await
}

async fn identity(flow: &Flow) -> Result<(String, Zeroizing<String>)> {
    let typed_user = flow.user.clone().filter(|user| !user.trim().is_empty());
    let typed_password = flow
        .password
        .clone()
        .filter(|password| !password.is_empty());
    if let Some(account) = &flow.account {
        let user = flow
            .hub
            .records()
            .get(account)
            .map(|record| record.user.clone());
        let saved = match flow.hub.keyring.load(account).await? {
            Some(Secret::Apple { password, .. }) => Some(password),
            _ => None,
        };
        if let (Some(user), Some(password)) = (user, typed_password.clone().or(saved)) {
            return Ok((user, password));
        }
    }
    match (typed_user, typed_password) {
        (Some(user), Some(password)) => Ok((user.trim().to_owned(), password)),
        _ => bail!(Error::Unreadable(t!(L10N, "signin-missing-apple"))),
    }
}

async fn converse(
    flow: &mut Flow,
    remote: &str,
    apple_id: &str,
    password: &Zeroizing<String>,
) -> Result<Secret> {
    let rclone = flow.hub.rclone.clone();
    let mut parameters = Map::new();
    parameters.insert("apple_id".into(), Value::String(apple_id.to_owned()));
    parameters.insert("password".into(), Value::String(password.to_string()));
    let mut question = rclone
        .configure(
            remote,
            BACKEND,
            parameters,
            json!({"obscure": true, "nonInteractive": true}),
        )
        .await?;
    let mut wrong = false;
    while !question.state.is_empty() {
        let (step, choices) = step_for(&question, wrong)?;
        flow.show(step).await;
        let result = match flow.answer().await? {
            Answer::Code { code } => code.chars().filter(char::is_ascii_digit).collect(),
            Answer::Text => ASK_FOR_TEXT.to_owned(),
            Answer::Phone { id } if choices.contains(&id) => id,
            Answer::Phone { .. } => bail!("the phone number isn't one Apple offered"),
        };
        flow.show(Step::Working).await;
        match rclone
            .continue_configuring(remote, &question.state, &result)
            .await
        {
            Ok(next) => {
                wrong = !next.error.is_empty();
                if !wrong {
                    question = next;
                }
            }
            Err(error)
                if question.state == "2fa_do" && error.to_string().contains("validate2FACode") =>
            {
                wrong = true
            }
            Err(error) if error.to_string().contains("validateSMSCode") => {
                bail!(Error::Failed(t!(L10N, "signin-code-expired")))
            }
            Err(error) => return Err(error),
        }
    }
    open_drive(flow, remote).await?;
    let live = rclone.remote(remote).await?;
    let field = |key: &str| {
        Zeroizing::new(
            live.get(key)
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned(),
        )
    };
    let trust_token = field("trust_token");
    if trust_token.is_empty() {
        bail!(Error::Failed(t!(L10N, "signin-unconfirmed-apple")));
    }
    Ok(Secret::Apple {
        password: password.clone(),
        trust_token,
        cookies: field("cookies"),
        calendar_password: None,
    })
}

fn unknown() -> Error {
    Error::Failed(t!(L10N, "signin-unknown-apple"))
}

fn step_for(question: &Question, wrong: bool) -> Result<(Step, Vec<String>)> {
    let option = question.option.as_ref().ok_or_else(unknown)?;
    let step = match option.name.as_str() {
        DEVICE_CODE => Step::Code {
            prompt: if wrong {
                t!(L10N, "signin-code-wrong")
            } else {
                t!(L10N, "signin-code-apple")
            },
            texted: false,
        },
        TEXTED_CODE => Step::Code {
            prompt: if wrong {
                t!(L10N, "signin-code-wrong")
            } else {
                let (_, phone) = option.help.split_once(TEXTED_TO).ok_or_else(unknown)?;
                t!(L10N, "signin-code-texted", phone = phone.trim())
            },
            texted: true,
        },
        PHONE => {
            let phones: Vec<Phone> = option
                .examples
                .iter()
                .flatten()
                .map(|example| Phone {
                    id: example.value.clone(),
                    number: example.help.clone(),
                })
                .collect();
            let choices = phones.iter().map(|phone| phone.id.clone()).collect();
            return Ok((Step::Phones { phones }, choices));
        }
        other => bail!(anyhow!("it asked for {other}").context(unknown())),
    };
    Ok((step, Vec::new()))
}

async fn open_drive(flow: &Flow, remote: &str) -> Result<()> {
    let mut logs = flow.hub.rclone.logs();
    let hub = flow.hub.clone();
    let session = flow.session.clone();
    let approval = tokio::spawn(async move {
        while let Ok(line) = logs.recv().await {
            if line.contains(WAITING_FOR_APPROVAL) {
                super::set(&hub, &session, Step::Approve).await;
                return;
            }
        }
    });
    let opened = flow.hub.rclone.list_top(&format!("{remote}:")).await;
    approval.abort();
    opened
}
