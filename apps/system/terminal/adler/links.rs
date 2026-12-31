use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};

use luft_i18n::t;
use serde::{Deserialize, Serialize};

use super::TERMINAL;
use crate::Sender;

const OPENABLE_SCHEMES: [&str; 6] = ["http", "https", "file", "mailto", "ftp", "sftp"];

/// Opens links in the app that is there for them, and counts the ones that can't be opened.
#[derive(Clone, Default)]
pub struct Links(Arc<AtomicU32>);

#[derive(Deserialize)]
pub struct Link {
    address: String,
    token: Option<String>,
}

#[derive(Serialize)]
struct Refused {
    count: u32,
    reason: String,
}

impl Links {
    pub fn follow(&self, out: Sender, link: Link) {
        let refused = self.0.clone();
        luft_app::spawn(async move {
            if let Err(reason) = open(&link.address, link.token.as_deref()).await {
                let count = refused.fetch_add(1, Ordering::Relaxed) + 1;
                out.send("terminal.link-refused", &Refused { count, reason });
            }
        });
    }
}

async fn open(uri: &str, token: Option<&str>) -> Result<(), String> {
    let (scheme, location) = uri
        .split_once(':')
        .map(|(scheme, location)| (scheme.to_ascii_lowercase(), location))
        .filter(|(scheme, _)| OPENABLE_SCHEMES.contains(&scheme.as_str()))
        .ok_or_else(|| t!(TERMINAL, "terminal-desktop-link-unsupported"))?;
    if scheme == "file" && !on_this_computer(location) {
        return Err(t!(TERMINAL, "terminal-desktop-link-elsewhere"));
    }
    luft_app::launch::open_async(uri, token)
        .await
        .map_err(|_| t!(TERMINAL, "terminal-desktop-link-failed"))
}

fn on_this_computer(location: &str) -> bool {
    let host = location
        .strip_prefix("//")
        .and_then(|rest| rest.split('/').next())
        .unwrap_or_default();
    host.is_empty()
        || host.eq_ignore_ascii_case("localhost")
        || host
            .as_bytes()
            .eq_ignore_ascii_case(rustix::system::uname().nodename().to_bytes())
}
