use crate::accounts::{Account, Credentials, Login, Protocol, SignInError};
use crate::protocols::Failure;
use crate::store::{Delivery, Inserted, Mailbox, Outgoing, Store, now};

use super::ops::Operation;

const RENEW_BEFORE: i64 = 60;

pub struct Context<'a> {
    pub store: &'a Store,
    pub account: &'a Account,
    pub changed: &'a dyn Fn(),
    pub arrived: &'a dyn Fn(&Mailbox, &[Inserted]),
}

pub trait Remote: Send {
    fn folders(&mut self, context: &Context) -> Result<Vec<Mailbox>, String>;
    fn sync(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String>;
    fn backfill(&mut self, context: &Context, mailbox: &Mailbox) -> Result<(), String>;
    fn identities(&mut self, context: &Context) -> Result<bool, String>;
    fn bodies(
        &mut self,
        mailbox: &Mailbox,
        wanted: &[(i64, String)],
    ) -> Result<Vec<(i64, Vec<u8>)>, String>;
    fn apply(&mut self, context: &Context, operation: &Operation) -> Result<(), Failure>;
    fn send(&mut self, context: &Context, outgoing: &Outgoing) -> Result<Delivery, String>;
    fn saves_sent_itself(&self) -> bool;
}

pub struct Connection {
    pub remote: Box<dyn Remote>,
    pub(super) expires: Option<i64>,
}

impl Connection {
    pub fn current(&self) -> bool {
        renewal(self.expires).is_none_or(|renew_at| renew_at > now())
    }
}

pub fn renewal(expires: Option<i64>) -> Option<i64> {
    expires.map(|expires| expires - RENEW_BEFORE)
}

fn open(account: &Account, login: Login) -> Result<Box<dyn Remote>, SignInError> {
    Ok(match &account.config.protocol {
        Protocol::Imap { .. } => Box::new(super::imap::connect(account, login)?),
        Protocol::Jmap { session } => Box::new(super::jmap::JmapRemote::connect(session, &login)?),
    })
}

pub fn signed_in<T>(
    account: &Account,
    credentials: &Credentials,
    mut attempt: impl FnMut(Login) -> Result<T, SignInError>,
) -> Result<(T, Option<i64>), SignInError> {
    let login = credentials.login(account)?;
    let expires = login.expires();
    let token = match &login {
        Login::Bearer { token, .. } => Some(token.clone()),
        Login::Password { .. } => None,
    };
    match (attempt(login), token) {
        (Ok(value), _) => Ok((value, expires)),
        (Err(SignInError::Refused(_)), Some(rejected)) => {
            let login = credentials.renew(account, &rejected)?;
            let expires = login.expires();
            attempt(login).map(|value| (value, expires))
        }
        (Err(error), _) => Err(error),
    }
}

pub fn connect(account: &Account, credentials: &Credentials) -> Result<Connection, SignInError> {
    let (remote, expires) = signed_in(account, credentials, |login| open(account, login))?;
    Ok(Connection { remote, expires })
}
