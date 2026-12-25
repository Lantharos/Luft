pub mod caldav;
pub mod graph;
pub mod http;
pub mod subscription;

use anyhow::{Result, anyhow};
use futures_util::future::BoxFuture;
use luft_accounts::client;
use luft_accounts::types::CalendarAccess;
use url::Url;

use crate::bus::Error;
use graph::Graph;
use http::Auth;

/// Where an account's calendars are and how to get in.
#[derive(Clone)]
pub enum Reach {
    Caldav { server: Url, auth: Auth },
    Graph(Graph),
}

/// How to find an account's calendars, asked again for every use because
/// tokens run out.
pub type Reaching = Box<dyn Fn(String) -> BoxFuture<'static, Result<Reach>> + Send + Sync>;

pub fn reach(account: String) -> BoxFuture<'static, Result<Reach>> {
    Box::pin(async move {
        let access = client::calendar_access(&account).await.map_err(|refused| {
            let words = refused.message;
            match refused.kind.as_deref() {
                Some("Offline") => Error::Offline(words).into(),
                Some("SignIn") => Error::SignIn(words).into(),
                Some("Gone") => Error::Gone(words).into(),
                _ => anyhow!(words),
            }
        })?;
        Ok(match access {
            CalendarAccess::Caldav {
                url,
                user,
                password,
            } => Reach::Caldav {
                server: Url::parse(&url)?,
                auth: Auth::Basic { user, password },
            },
            CalendarAccess::CaldavToken { url, token } => Reach::Caldav {
                server: Url::parse(&url)?,
                auth: Auth::Bearer { token },
            },
            CalendarAccess::Graph { token } => {
                Reach::Graph(Graph::new(Url::parse(graph::ADDRESS)?, token))
            }
        })
    })
}

/// Runs what waits for a server away from the threads that answer the desktop.
pub async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    tokio::task::spawn_blocking(work).await?
}
