pub mod apps;
pub mod caldav;
pub mod dropbox;
pub mod google;
pub mod nextcloud;
pub mod oauth;
pub mod onedrive;
pub mod tokens;
pub mod trouble;

use std::sync::LazyLock;
use std::time::Duration;

use luft_accounts::types::Provider;
use serde_json::{Map, Value};

use crate::store::{Record, Secret};

const ANSWER: Duration = Duration::from_secs(30);

pub fn http() -> &'static ureq::Agent {
    static AGENT: LazyLock<ureq::Agent> = LazyLock::new(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(ANSWER))
            .tls_config(luft_tls::ureq(luft_tls::Peer::Anyone))
            .build()
            .into()
    });
    &AGENT
}

pub fn backend(provider: Provider) -> &'static str {
    match provider {
        Provider::Onedrive => "onedrive",
        Provider::Dropbox => "dropbox",
        Provider::Icloud => "iclouddrive",
        Provider::Nextcloud | Provider::Webdav => "webdav",
        Provider::Google => "drive",
        Provider::Caldav => unreachable!("calendar accounts have no drive"),
    }
}

pub fn parameters(record: &Record, secret: &Secret) -> Map<String, Value> {
    let mut parameters: Map<String, Value> = record
        .options
        .iter()
        .map(|(key, value)| (key.clone(), Value::String(value.clone())))
        .collect();
    parameters.extend(secret.parameters());
    if record.provider == Provider::Icloud {
        parameters.insert("apple_id".into(), record.user.clone().into());
    }
    let app = match record.provider {
        Provider::Onedrive => Some(&apps::ONEDRIVE),
        Provider::Dropbox => Some(&apps::DROPBOX),
        Provider::Google => Some(&apps::GOOGLE),
        _ => None,
    };
    if record.provider == Provider::Google {
        parameters.insert("scope".into(), "drive".into());
        parameters.insert("skip_gdocs".into(), "true".into());
    }
    if let Some(app) = app {
        parameters.insert("client_id".into(), app.client_id.into());
        if let Some(secret) = app.client_secret {
            parameters.insert("client_secret".into(), secret.into());
        }
    }
    parameters
}

pub fn encode_path(path: &str) -> String {
    path.split('/')
        .map(|part| {
            url::form_urlencoded::byte_serialize(part.as_bytes())
                .collect::<String>()
                .replace('+', "%20")
        })
        .collect::<Vec<_>>()
        .join("/")
}
