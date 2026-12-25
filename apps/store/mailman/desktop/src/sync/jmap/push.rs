use std::time::Duration;

use crate::accounts::{Account, Credentials, SignInError};
use crate::protocols::jmap::{self, Client};
use crate::protocols::sse::EventStream;
use crate::store::now;
use crate::sync::push::{Ended, Watch};
use crate::sync::remote::{renewal, signed_in};

const SILENCE: Duration = Duration::from_secs(jmap::PING * 2 + 15);

pub fn listen(
    session: &str,
    account: &Account,
    credentials: &Credentials,
    watch: &Watch,
) -> Result<Ended, String> {
    let (source, expires) = signed_in(account, credentials, |login| -> Result<_, SignInError> {
        Ok(Client::connect(session, &login)?
            .event_source()
            .map(|url| (url, jmap::authorization(&login))))
    })?;
    let Some((url, authorization)) = source else {
        return Ok(Ended::Unsupported);
    };
    let mut events = EventStream::open(&url, &authorization, SILENCE)?;
    if !watch.attach(events.handle()?) {
        return Ok(Ended::Stopped);
    }
    watch.listening();
    let renew_at = renewal(expires);
    loop {
        let event = events.next()?;
        if renew_at.is_some_and(|renew_at| renew_at <= now()) {
            return Ok(Ended::Renewing);
        }
        if event == "state" {
            watch.arrived();
        }
    }
}
