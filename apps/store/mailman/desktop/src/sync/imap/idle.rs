use std::time::Duration;

use crate::accounts::{Account, Credentials, Protocol, SignInError};
use crate::protocols::imap::Client;
use crate::store::now;
use crate::sync::push::{Ended, Watch};
use crate::sync::remote::{renewal, signed_in};

const IDLE_FOR: i64 = 10 * 60;

pub fn listen(
    account: &Account,
    credentials: &Credentials,
    watch: &Watch,
) -> Result<Ended, String> {
    let Protocol::Imap { imap, .. } = &account.config.protocol else {
        return Ok(Ended::Unsupported);
    };
    let (mut client, expires) =
        signed_in(account, credentials, |login| -> Result<_, SignInError> {
            let mut client = Client::connect(imap)?;
            client.login(&login)?;
            Ok(client)
        })?;
    if !client.has("IDLE") {
        client.logout();
        return Ok(Ended::Unsupported);
    }
    if !watch.attach(client.handle()?) {
        return Ok(Ended::Stopped);
    }
    client.select("INBOX", None, false)?;
    watch.listening();
    let renew_at = renewal(expires);
    while !watch.stopped() {
        let until = renew_at.map_or(now() + IDLE_FOR, |renew_at| renew_at.min(now() + IDLE_FOR));
        if until <= now() {
            client.logout();
            return Ok(Ended::Renewing);
        }
        if client.idle(Duration::from_secs((until - now()) as u64))? {
            watch.arrived();
        }
    }
    Ok(Ended::Stopped)
}
