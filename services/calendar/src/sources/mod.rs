pub mod caldav;
pub mod graph;
pub mod http;
pub mod subscription;

use anyhow::{Result, anyhow};
use luft_accounts::client;
use luft_accounts::types::CalendarAccess;
use url::Url;

use http::Auth;

/// Where an account's calendars are and how to get in: a CalDAV server's
/// address, or Microsoft's Graph when there's none.
pub struct Reach {
    pub auth: Auth,
    pub server: Option<Url>,
}

pub async fn reach(account: &str) -> Result<Reach> {
    let access = client::calendar_access(account)
        .await
        .map_err(|message| anyhow!(message))?;
    Ok(match access {
        CalendarAccess::Caldav {
            url,
            user,
            password,
        } => Reach {
            auth: Auth::Basic { user, password },
            server: Some(Url::parse(&url)?),
        },
        CalendarAccess::CaldavToken { url, token } => Reach {
            auth: Auth::Bearer { token },
            server: Some(Url::parse(&url)?),
        },
        CalendarAccess::Graph { token } => Reach {
            auth: Auth::Bearer { token },
            server: None,
        },
    })
}
