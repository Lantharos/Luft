use std::fs;
use std::io;
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::os::unix::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::Arc;

use rustix::fs::{Mode, OFlags};
use rustix::io::Errno;
use rustix::process::{Pid, PidfdFlags, pidfd_open};
use rustix::pty::{OpenptFlags, grantpt, openpt, ptsname, unlockpt};
use rustix::termios::{Winsize, tcgetpgrp, tcsetwinsize};

use super::scope;
use crate::apps::terminal::backend::engine::Size;

/// Signals that would stay without effect in the shell if whoever started Terminal ignored them.
const STOPPING: [i32; 8] = [
    libc::SIGHUP,
    libc::SIGINT,
    libc::SIGQUIT,
    libc::SIGTERM,
    libc::SIGCHLD,
    libc::SIGTSTP,
    libc::SIGTTIN,
    libc::SIGTTOU,
];

/// What a program thinks is its terminal, from our side.
pub struct Pty {
    master: Arc<OwnedFd>,
    shell: Child,
    exit: OwnedFd,
    unsent: Vec<u8>,
}

/// Tells which program a terminal is running, from any thread.
#[derive(Clone)]
pub struct Foreground {
    master: Arc<OwnedFd>,
    shell: Pid,
}

impl Foreground {
    /// The name of the program in front, unless it's the shell.
    pub fn name(&self) -> Option<String> {
        let group = tcgetpgrp(&*self.master).ok()?;
        if group == self.shell {
            return None;
        }
        let name = fs::read_to_string(format!("/proc/{}/comm", group.as_raw_nonzero())).ok()?;
        Some(name.trim_end().to_owned())
    }
}

fn window(size: Size) -> Winsize {
    let [width, height] = size.cell;
    Winsize {
        ws_row: size.rows,
        ws_col: size.columns,
        ws_xpixel: (u32::from(size.columns) * width) as u16,
        ws_ypixel: (u32::from(size.rows) * height) as u16,
    }
}

impl Pty {
    pub fn start(mut command: Command, size: Size) -> io::Result<Self> {
        let master = openpt(OpenptFlags::RDWR | OpenptFlags::NOCTTY | OpenptFlags::CLOEXEC)?;
        grantpt(&master)?;
        unlockpt(&master)?;
        tcsetwinsize(&master, window(size))?;
        let name = ptsname(&master, Vec::new())?;
        let replica = rustix::fs::open(
            name.as_c_str(),
            OFlags::RDWR | OFlags::NOCTTY | OFlags::CLOEXEC,
            Mode::empty(),
        )?;
        command
            .stdin(Stdio::from(replica.try_clone()?))
            .stdout(Stdio::from(replica.try_clone()?))
            .stderr(Stdio::from(replica));
        unsafe {
            command.pre_exec(|| {
                for signal in STOPPING {
                    libc::signal(signal, libc::SIG_DFL);
                }
                rustix::process::setsid()?;
                rustix::process::ioctl_tiocsctty(rustix::stdio::stdin())?;
                Ok(())
            });
        }
        let shell = command.spawn()?;
        scope::separate(shell.id());
        rustix::fs::fcntl_setfl(&master, OFlags::NONBLOCK)?;
        let exit = pidfd_open(Pid::from_child(&shell), PidfdFlags::empty())?;
        Ok(Self {
            master: Arc::new(master),
            shell,
            exit,
            unsent: Vec::new(),
        })
    }

    pub fn foreground(&self) -> Foreground {
        Foreground {
            master: self.master.clone(),
            shell: Pid::from_child(&self.shell),
        }
    }

    pub fn exit(&self) -> BorrowedFd<'_> {
        self.exit.as_fd()
    }

    pub fn resize(&self, size: Size) -> io::Result<()> {
        Ok(tcsetwinsize(&*self.master, window(size))?)
    }

    pub fn write(&mut self, bytes: &[u8]) {
        self.unsent.extend_from_slice(bytes);
        self.send();
    }

    pub fn sending(&self) -> bool {
        !self.unsent.is_empty()
    }

    /// Writes as much as the program takes for now.
    pub fn send(&mut self) {
        let mut sent = 0;
        while sent < self.unsent.len() {
            match rustix::io::write(&*self.master, &self.unsent[sent..]) {
                Ok(count) => sent += count,
                Err(Errno::INTR) => {}
                Err(Errno::AGAIN) => break,
                Err(_) => sent = self.unsent.len(),
            }
        }
        self.unsent.drain(..sent);
    }

    /// Reads what there is. `Ok(0)` is for nothing yet, and an error for nothing ever again.
    pub fn read(&self, buffer: &mut [u8]) -> io::Result<usize> {
        match rustix::io::read(&*self.master, buffer) {
            Ok(0) => Err(io::ErrorKind::UnexpectedEof.into()),
            Ok(count) => Ok(count),
            Err(Errno::AGAIN | Errno::INTR) => Ok(0),
            Err(error) => Err(error.into()),
        }
    }

    pub fn collect(mut self) {
        let _ = self.shell.wait();
    }
}

impl AsFd for Pty {
    fn as_fd(&self) -> BorrowedFd<'_> {
        self.master.as_fd()
    }
}
