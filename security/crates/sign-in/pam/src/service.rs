use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;
use std::time::Duration;

use luft_sign_in_wire::{Reply, Request, SOCKET, Secret, read, write};

pub const PASSWORD: &str = "password";

const QUESTION_PATIENCE: Duration = Duration::from_secs(10);
const WAIT_PATIENCE: Duration = Duration::from_secs(320);
const REPEAT_MS: i32 = 400;

fn connect(patience: Duration) -> Option<UnixStream> {
    let stream = UnixStream::connect(SOCKET).ok()?;
    stream.set_write_timeout(Some(QUESTION_PATIENCE)).ok()?;
    stream.set_read_timeout(Some(patience)).ok()?;
    Some(stream)
}

fn ask(request: &Request) -> Option<Reply> {
    let mut stream = connect(QUESTION_PATIENCE)?;
    write(&mut stream, request).ok()?;
    read::<Reply>(&mut stream).ok()
}

/// Asks the sign-in service whether `user` may use their password, or
/// with `confirming` confirm it's them with it. Without an answer from it
/// the password stays allowed, so a service that can't start never locks
/// anyone out.
pub fn password_allowed(user: &str, confirming: bool) -> bool {
    !matches!(
        ask(&Request::PasswordAllowed {
            user: user.to_owned(),
            confirming,
        }),
        Some(Reply::Allowed(false))
    )
}

/// The same for the fingerprint.
pub fn fingerprint_allowed(user: &str, confirming: bool) -> bool {
    !matches!(
        ask(&Request::FingerprintAllowed {
            user: user.to_owned(),
            confirming,
        }),
        Some(Reply::Allowed(false))
    )
}

/// The ways `user` may confirm it's them from where this runs, best first,
/// or only the password when the service can't say.
pub fn ways(user: &str) -> Vec<String> {
    match ask(&Request::Ways {
        user: user.to_owned(),
    }) {
        Some(Reply::Ways(ways)) => ways,
        _ => vec![PASSWORD.to_owned()],
    }
}

fn silent(stream: &UnixStream) -> bool {
    let mut poll = libc::pollfd {
        fd: stream.as_raw_fd(),
        events: libc::POLLIN,
        revents: 0,
    };
    unsafe { libc::poll(&raw mut poll, 1, REPEAT_MS) <= 0 }
}

/// Runs the service's conversation for `request`, handing each question and
/// notice to `relay`, and returns how it ended. With `repeating`, a notice is
/// said again while the service waits for a key or card: greetd can only end
/// a sign-in when its rules say something.
pub fn converse(
    request: &Request,
    repeating: bool,
    mut relay: impl FnMut(&Reply) -> Option<Vec<u8>>,
) -> Option<Reply> {
    let mut stream = connect(WAIT_PATIENCE)?;
    write(&mut stream, request).ok()?;
    loop {
        let reply = read::<Reply>(&mut stream).ok()?;
        match reply {
            Reply::Ask(_) => {
                let answer = relay(&reply)?;
                write(&mut stream, &Request::Answer(Secret::new(answer))).ok()?;
            }
            Reply::Tell(_) => {
                relay(&reply);
                while repeating && silent(&stream) {
                    relay(&reply)?;
                }
            }
            ended => return Some(ended),
        }
    }
}
