use std::collections::BTreeMap;

use anyhow::{Result, bail};
use luft_accounts::types::{Provider, Step};
use luft_i18n::t;

use super::Flow;
use crate::L10N;
use crate::accounts::{self, NewAccount};
use crate::bus::Error;
use crate::providers::{apps, dropbox, oauth};
use crate::store::Secret;

pub async fn run(flow: &mut Flow, app: &'static apps::App) -> Result<String> {
    if !app.registered() {
        bail!(Error::Failed(t!(
            L10N,
            "signin-not-set-up",
            service = flow.provider.name()
        )));
    }
    let scope = apps::scope(flow.provider, app, &flow.services);
    let pending = oauth::begin(app, &scope).await?;
    flow.show(Step::Browser {
        url: pending.url.clone(),
    })
    .await;
    let tokens = pending.finish().await?;
    flow.show(Step::Working).await;
    let provider = flow.provider;
    let user = match (provider, tokens.claims.email) {
        (Provider::Dropbox, _) => {
            let access = tokens.access;
            tokio::task::spawn_blocking(move || dropbox::email(&access)).await??
        }
        (_, Some(email)) => email,
        (_, None) => bail!("the answer doesn't say which account signed in"),
    };
    accounts::add(
        &flow.hub,
        NewAccount {
            provider,
            user: user.to_lowercase(),
            server: None,
            options: BTreeMap::new(),
            secret: Secret::Token {
                token: tokens.rclone,
            },
            services: flow.services.clone(),
        },
        flow.account.clone(),
    )
    .await
}
