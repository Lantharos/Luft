use adler::{App, command};

const OPENABLE_SCHEMES: [&str; 6] = ["http", "https", "file", "mailto", "ftp", "sftp"];

/// Why a link wasn't opened.
#[adler::data]
pub enum Refusal {
    /// It is of a kind that could do harm.
    Unsupported,
    /// It is for a file on another computer.
    Elsewhere,
    /// No app opens it.
    Failed,
}

/// Opens a link in the app that is there for it, or says why it doesn't.
#[command]
pub async fn follow_link(app: App, address: String) -> Option<Refusal> {
    let Some((scheme, location)) = address.split_once(':') else {
        return Some(Refusal::Unsupported);
    };
    let scheme = scheme.to_ascii_lowercase();
    if !OPENABLE_SCHEMES.contains(&scheme.as_str()) {
        return Some(Refusal::Unsupported);
    }
    if scheme == "file" && !on_this_computer(location) {
        return Some(Refusal::Elsewhere);
    }
    let token = app.activation_token().await;
    let opened = luft_app::launch::open_async(&address, token.as_deref()).await;
    opened.is_err().then_some(Refusal::Failed)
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
