use std::io;
use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;
use std::thread;
use std::time::Duration;

use luft_sign_in_wire::{Notice, Question, Reply, Request, Secret, read, write};

const ANSWER_PATIENCE: Duration = Duration::from_secs(300);

/// The sign-in module on the other end, which relays questions to whoever
/// signs in.
pub struct Conversation {
    stream: UnixStream,
}

impl Conversation {
    pub fn new(stream: UnixStream) -> Self {
        Self { stream }
    }

    pub fn stream(&mut self) -> &mut UnixStream {
        &mut self.stream
    }

    pub fn raw_fd(&self) -> i32 {
        self.stream.as_raw_fd()
    }

    pub fn reply(&mut self, reply: &Reply) -> io::Result<()> {
        write(&mut self.stream, reply).map_err(io::Error::other)
    }

    pub fn tell(&mut self, notice: Notice) -> io::Result<()> {
        self.reply(&Reply::Tell(notice))
    }

    pub fn ask(&mut self, question: Question) -> io::Result<Secret> {
        self.reply(&Reply::Ask(question))?;
        self.stream.set_read_timeout(Some(ANSWER_PATIENCE))?;
        match read::<Request>(&mut self.stream).map_err(io::Error::other)? {
            Request::Answer(answer) => Ok(answer),
            _ => Err(io::Error::other("expected an answer")),
        }
    }

    /// Runs `wait`, and `stop` the moment the module hangs up, so nothing is
    /// held for someone who gave up.
    pub fn cancellable<T>(
        &self,
        stop: impl FnOnce() + Send,
        wait: impl FnOnce() -> T,
    ) -> io::Result<T> {
        let (finished, finish) = io::pipe()?;
        let fd = self.raw_fd();
        Ok(thread::scope(|scope| {
            scope.spawn(move || {
                if hung_up(fd, finished.as_raw_fd(), -1) {
                    stop();
                }
            });
            let result = wait();
            drop(finish);
            result
        }))
    }

    /// Whether the module hung up, because the person gave up or chose
    /// another way.
    pub fn gone(&self) -> bool {
        hung_up(self.raw_fd(), -1, 0)
    }
}

/// Waits until the module hangs up or `other` is readable or closed, for
/// `timeout_ms` at most or for good when that is -1. Answers whether the
/// module hung up.
pub fn hung_up(fd: i32, other: i32, timeout_ms: i32) -> bool {
    let mut ready = [
        libc::pollfd {
            fd,
            events: libc::POLLRDHUP,
            revents: 0,
        },
        libc::pollfd {
            fd: other,
            events: libc::POLLIN,
            revents: 0,
        },
    ];
    let count = loop {
        let count = unsafe { libc::poll(ready.as_mut_ptr(), 2, timeout_ms) };
        if count >= 0 || io::Error::last_os_error().kind() != io::ErrorKind::Interrupted {
            break count;
        }
    };
    count > 0 && ready[0].revents & (libc::POLLRDHUP | libc::POLLHUP | libc::POLLERR) != 0
}
