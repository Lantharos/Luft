use std::io;
use std::os::fd::AsRawFd;
use std::path::Path;
use std::thread;
use std::time::{Duration, Instant};

use luft_sign_in_wire::{Notice, Problem, Question, Reply, Token};

use super::conversation::{Conversation, hung_up};
use crate::card::random;
use crate::fido::{self, Assertion, Device, Error};
use crate::rules::Rules;
use crate::store::{SecurityKey, Store};
use crate::watch::Nodes;

const PATIENCE: Duration = Duration::from_secs(120);
/// How soon a key that didn't answer is asked again.
const ASK_AGAIN: Duration = Duration::from_millis(400);

pub fn problem(error: Error, device: &Device) -> Problem {
    match error {
        Error::WrongPin => Problem::WrongPin {
            tries_left: device.pin_tries_left(),
        },
        Error::PinBlocked => Problem::Blocked,
        Error::TimedOut => Problem::TimedOut,
        Error::PinTooSimple | Error::NoCredential => Problem::NotEnrolledHere,
        Error::Failed(reason) => Problem::Failed(reason),
    }
}

/// A plugged-in key that holds one of the person's credentials.
pub struct Plugged {
    device: Device,
    pub key: SecurityKey,
    pub node: String,
}

/// Looks for a plugged-in key that holds one of `keys`. With `wait`, asks
/// for one to be plugged in when none is there yet, and waits for it;
/// without, it skips.
fn find(
    conversation: &mut Conversation,
    keys: &[SecurityKey],
    wait: bool,
) -> Result<Plugged, Reply> {
    let started = Instant::now();
    let mut asked = false;
    let mut probed = Vec::new();
    let nodes =
        Nodes::watch(libc::IN_CREATE | libc::IN_ATTRIB | libc::IN_DELETE).map_err(unwatched)?;
    loop {
        probed.retain(|path: &String| Path::new(path).exists());
        let mut unanswered = false;
        for plugged in fido::plugged().unwrap_or_default() {
            if probed.contains(&plugged.path) {
                continue;
            }
            let Ok(device) = Device::open(&plugged.path) else {
                unanswered = true;
                continue;
            };
            let mut answered = true;
            for key in keys {
                match device.holds(fido::RELYING_PARTY, &key.credential) {
                    Ok(true) => {
                        return Ok(Plugged {
                            device,
                            key: key.clone(),
                            node: plugged.path,
                        });
                    }
                    Ok(false) => {}
                    Err(_) => answered = false,
                }
            }
            if answered {
                probed.push(plugged.path);
            } else {
                unanswered = true;
            }
        }
        if !wait {
            return Err(Reply::Skipped);
        }
        if !asked {
            asked = true;
            conversation
                .tell(Notice::PlugInKey)
                .map_err(|_| Reply::Refused(Problem::TimedOut))?;
        }
        let left = PATIENCE.saturating_sub(started.elapsed());
        let patience = if unanswered {
            left.min(ASK_AGAIN)
        } else {
            left
        };
        let gone = nodes
            .wait(conversation.raw_fd(), libc::POLLRDHUP, Some(patience))
            .map_err(unwatched)?;
        if gone || left.is_zero() {
            return Err(Reply::Refused(Problem::TimedOut));
        }
    }
}

fn unwatched(error: io::Error) -> Reply {
    Reply::Refused(Problem::Failed(error.to_string()))
}

/// Runs `wait` while cancelling it on the key the moment the module hangs
/// up, so a touch nobody gives doesn't hold the key.
fn cancellable<T>(
    conversation: &Conversation,
    device: &Device,
    wait: impl FnOnce() -> Result<T, Error>,
) -> Result<T, Error> {
    let (finished, finish) = io::pipe().map_err(|error| Error::Failed(error.to_string()))?;
    let fd = conversation.raw_fd();
    thread::scope(|scope| {
        scope.spawn(move || {
            if hung_up(fd, finished.as_raw_fd(), -1) {
                device.cancel();
            }
        });
        let result = wait();
        drop(finish);
        result
    })
}

fn authenticate(
    conversation: &mut Conversation,
    plugged: &Plugged,
    salt: Option<&[u8; 32]>,
) -> Result<Assertion, Reply> {
    if plugged.device.verifies_by_itself() {
        match touch(conversation, plugged, None, salt) {
            Err(Reply::Refused(Problem::WrongPin { .. } | Problem::Blocked))
                if plugged.device.has_pin() => {}
            result => return result,
        }
    }
    let pin = conversation
        .ask(Question::KeyPin)
        .map_err(|_| Reply::Refused(Problem::TimedOut))?;
    if pin.expose().is_empty() && salt.is_none() {
        return Err(Reply::Skipped);
    }
    let pin = std::str::from_utf8(pin.expose())
        .map_err(|_| Reply::Refused(Problem::WrongPin { tries_left: None }))?;
    touch(conversation, plugged, Some(pin), salt)
}

/// Asks for the touch and has the key sign a fresh challenge, deriving
/// its secret too when `salt` is given.
fn touch(
    conversation: &mut Conversation,
    plugged: &Plugged,
    pin: Option<&str>,
    salt: Option<&[u8; 32]>,
) -> Result<Assertion, Reply> {
    if conversation.tell(Notice::TouchKey).is_err() {
        return Err(Reply::Refused(Problem::TimedOut));
    }
    let challenge = random::<32>();
    let device = &plugged.device;
    match cancellable(conversation, device, || {
        device.assert(
            fido::RELYING_PARTY,
            &plugged.key.credential(),
            &challenge,
            salt,
            pin,
        )
    }) {
        Ok(assertion) if assertion.verified => Ok(assertion),
        Ok(_) => Err(Reply::Refused(Problem::Failed(
            "the key's answer didn't check out".into(),
        ))),
        Err(error) => Err(Reply::Refused(problem(error, device))),
    }
}

/// Signs in with a key someone enrolled, telling `signed_in` which key it
/// was and where it's plugged in.
pub fn verify(
    conversation: &mut Conversation,
    uid: u32,
    rules: &Rules,
    signed_in: impl FnOnce(&Plugged),
) -> Reply {
    let person = match Store::system().person(uid) {
        Ok(person) => person,
        Err(error) => return Reply::Refused(Problem::Failed(error.to_string())),
    };
    let locked = crate::ways::locked(uid);
    let keys = rules.login(&person, locked).keys;
    if keys.is_empty() {
        return Reply::Refused(Problem::NothingEnrolled);
    }
    let attempt = find(conversation, &keys, true).and_then(|plugged| {
        let assertion = authenticate(conversation, &plugged, Some(&plugged.key.salt()))?;
        if locked && assertion.secret.is_none() {
            return Err(Reply::Refused(Problem::Failed(
                "the key didn't return a storage secret".into(),
            )));
        }
        Ok((plugged, assertion))
    });
    match attempt {
        Ok((plugged, assertion)) => {
            signed_in(&plugged);
            Reply::Verified(assertion.secret.map(|secret| Token {
                id: plugged.key.id.clone(),
                secret: secret.into(),
                enrolled: person.enrolled(),
            }))
        }
        Err(reply) => reply,
    }
}

/// Confirms it's the person for an administrator's prompt, without the
/// secret that unlocks the keyring. Without `wait`, only a key plugged in
/// already counts. An empty PIN skips to the next way.
pub fn confirm(conversation: &mut Conversation, keys: &[SecurityKey], wait: bool) -> Reply {
    let attempt = find(conversation, keys, wait)
        .and_then(|plugged| authenticate(conversation, &plugged, None));
    match attempt {
        Ok(_) => Reply::Verified(None),
        Err(reply) => reply,
    }
}
