mod card;
mod conversation;
mod key;

use std::io;
use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;
use std::sync::Arc;
use std::time::Duration;

use luft_dbus::idle::Idle;
use luft_sign_in_wire::{
    Admission, Problem, Question, Reply, Request, Session, Way, exchange, read,
};
use tokio::net::UnixListener;
use zbus::Connection;

use crate::recovery;
use crate::rules::Rules;
use crate::sessions;
use crate::store::{Person, Store};
use crate::watch::{SignedIn, Watches, key_device};
use crate::ways::{self, Ways};
use conversation::Conversation;

const REQUEST_PATIENCE: Duration = Duration::from_secs(10);

pub struct Verifier {
    pub connection: Connection,
    pub idle: Arc<Idle>,
    pub watches: Arc<Watches>,
}

impl Verifier {
    pub async fn serve(self: Arc<Self>, listener: UnixListener) -> io::Result<()> {
        loop {
            let (stream, _) = listener.accept().await?;
            let verifier = self.clone();
            tokio::spawn(async move {
                let idle = verifier.idle.clone();
                let _activity = idle.hold();
                let Ok(stream) = stream.into_std() else {
                    return;
                };
                let handle = tokio::runtime::Handle::current();
                let _ = tokio::task::spawn_blocking(move || verifier.answer(stream, &handle)).await;
            });
        }
    }

    fn answer(&self, stream: UnixStream, runtime: &tokio::runtime::Handle) {
        let Some(peer) = peer(&stream) else {
            return;
        };
        if peer.uid != 0 || stream.set_nonblocking(false).is_err() {
            return;
        }
        let _ = stream.set_read_timeout(Some(REQUEST_PATIENCE));
        let mut conversation = Conversation::new(stream);
        let Ok(request) = read::<Request>(conversation.stream()) else {
            return;
        };
        let at_computer = || runtime.block_on(sessions::at_computer(&self.connection, peer.pid));
        let reply = match request {
            Request::PasswordAllowed { user, confirming } => {
                Reply::Allowed(password_allowed(&user, &rules(confirming)))
            }
            Request::FingerprintAllowed { user, confirming } => {
                Reply::Allowed(fingerprint_allowed(&user, &rules(confirming)))
            }
            Request::Ways { user } => Reply::Ways(confirming_ways(&user, at_computer())),
            Request::Verify { user, way } => {
                let Some(uid) = ways::uid_of(&user) else {
                    let _ = conversation.reply(&Reply::Refused(Problem::NothingEnrolled));
                    return;
                };
                let reply = self.verify(&mut conversation, &user, uid, way, runtime);
                if let Reply::Refused(problem) = &reply {
                    eprintln!("Signing {user} in with {way:?} didn't work: {problem:?}");
                }
                reply
            }
            Request::Confirm { user, way } => {
                let reply = confirm(&mut conversation, &user, way, at_computer());
                if let Reply::Refused(problem) = &reply {
                    eprintln!("Confirming it's {user} with {way:?} didn't work: {problem:?}");
                }
                reply
            }
            Request::Answer(_) => return,
        };
        let _ = conversation.reply(&reply);
    }

    fn verify(
        &self,
        conversation: &mut Conversation,
        user: &str,
        uid: u32,
        way: Way,
        runtime: &tokio::runtime::Handle,
    ) -> Reply {
        let rules = Rules::signing_in();
        let signed_in = |signed_in: SignedIn| {
            let _guard = runtime.enter();
            self.watches
                .signed_in(uid, signed_in, &self.connection, &self.idle);
        };
        match way {
            Way::SecurityKey => key::verify(conversation, uid, &rules, |plugged| {
                if let Some(device) = key_device(&plugged.node) {
                    signed_in(SignedIn::SecurityKey {
                        id: plugged.key.id.clone(),
                        node: plugged.node.clone(),
                        device,
                    });
                }
            }),
            Way::SmartCard => card::verify(conversation, uid, &rules, |card, reader| {
                signed_in(SignedIn::SmartCard {
                    id: card.id.clone(),
                    reader: reader.to_owned(),
                });
            }),
            Way::RecoveryKey => self.recover(conversation, user, uid, runtime),
        }
    }

    fn recover(
        &self,
        conversation: &mut Conversation,
        user: &str,
        uid: u32,
        runtime: &tokio::runtime::Handle,
    ) -> Reply {
        if !Rules::signing_in().allows(luft_policy::SignInWay::Password) {
            return Reply::Refused(Problem::Failed(
                "Password sign-in is disabled by policy".into(),
            ));
        }
        let Ok(words) = conversation.ask(Question::RecoveryKey) else {
            return Reply::Refused(Problem::TimedOut);
        };
        let accepted = if ways::private_homes() {
            matches!(
                exchange(Session::Startup {
                    user: user.to_owned(),
                    recovery: Some(words),
                }),
                Ok(Admission::Ready)
            )
        } else {
            let words = String::from_utf8_lossy(words.expose());
            runtime.block_on(recovery::opens_the_disk(&self.connection, &words))
        };
        if !accepted {
            return Reply::Refused(Problem::WrongRecoveryKey);
        }
        match Store::system().change(uid, |person| person.password = true) {
            Ok(_) => Reply::PasswordBack,
            Err(error) => Reply::Refused(Problem::Failed(error.to_string())),
        }
    }
}

fn rules(confirming: bool) -> Rules {
    if confirming {
        Rules::confirming()
    } else {
        Rules::signing_in()
    }
}

/// What of `user`'s counts under `rules`, and the ways that leaves them.
fn person_ways(user: &str, rules: &Rules) -> Option<(Person, Ways)> {
    let uid = ways::uid_of(user)?;
    let locked = ways::locked(uid);
    let person = rules.login(&Store::system().person(uid).ok()?, locked);
    let fingerprint = (!locked || ways::prepared(uid))
        && ways::has_fingerprints(user)
        && rules.allows(luft_policy::SignInWay::Fingerprint);
    let ways = Ways::of(&person, fingerprint);
    Some((person, ways))
}

fn password_allowed(user: &str, rules: &Rules) -> bool {
    person_ways(user, rules).is_none_or(|(_, ways)| ways.password())
}

fn fingerprint_allowed(user: &str, rules: &Rules) -> bool {
    person_ways(user, rules).is_none_or(|(_, ways)| ways.fingerprint)
}

fn confirming_ways(user: &str, at_computer: bool) -> Vec<String> {
    person_ways(user, &Rules::confirming()).map_or_else(
        || vec![ways::PASSWORD.to_owned()],
        |(_, ways)| ways.usable(at_computer),
    )
}

/// Confirms it's `user` for an administrator, only ever with a key or card
/// at the computer itself. Without a chosen way, a key or card plugged in
/// already is used, and the rules go on to the fingerprint and password
/// when there's none; with nothing else allowed, it waits for one.
fn confirm(
    conversation: &mut Conversation,
    user: &str,
    way: Option<Way>,
    at_computer: bool,
) -> Reply {
    let Some((person, ways)) = person_ways(user, &Rules::confirming()) else {
        return Reply::Skipped;
    };
    match way {
        Some(_) if !at_computer => Reply::Refused(Problem::NotHere),
        Some(Way::SecurityKey) if ways.security_key => {
            key::confirm(conversation, &person.keys, true)
        }
        Some(Way::SmartCard) if ways.smart_card => card::confirm(conversation, &person.cards, true),
        Some(_) => Reply::Refused(Problem::NothingEnrolled),
        None if !at_computer => Reply::Skipped,
        None => match plugged(conversation, &person, ways) {
            Reply::Skipped if ways.password() || ways.fingerprint => Reply::Skipped,
            Reply::Skipped if ways.security_key => key::confirm(conversation, &person.keys, true),
            Reply::Skipped if ways.smart_card => card::confirm(conversation, &person.cards, true),
            reply => reply,
        },
    }
}

fn plugged(conversation: &mut Conversation, person: &Person, ways: Ways) -> Reply {
    let key = if ways.security_key {
        key::confirm(conversation, &person.keys, false)
    } else {
        Reply::Skipped
    };
    match key {
        Reply::Skipped if ways.smart_card => card::confirm(conversation, &person.cards, false),
        reply => reply,
    }
}

struct Peer {
    uid: u32,
    pid: u32,
}

fn peer(stream: &UnixStream) -> Option<Peer> {
    let mut credentials = libc::ucred {
        pid: 0,
        uid: 0,
        gid: 0,
    };
    let mut length = size_of::<libc::ucred>() as libc::socklen_t;
    let result = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            (&raw mut credentials).cast(),
            &raw mut length,
        )
    };
    (result == 0).then(|| Peer {
        uid: credentials.uid,
        pid: u32::try_from(credentials.pid).unwrap_or(0),
    })
}
