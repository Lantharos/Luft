use std::ffi::OsStr;
use std::io::{ErrorKind, Read, Write};
use std::os::unix::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail, ensure};
use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::io::{Errno, ioctl_fionbio};
use rustix::process::{Pid, PidfdFlags, Signal, kill_process_group, pidfd_open};

use crate::system::secrets::secret::Secret;

const USUAL_LIMIT: Duration = Duration::from_secs(5 * 60);

pub struct Tool {
    command: Command,
    input: Option<Secret>,
    limit: Option<Duration>,
    tolerated: Option<i32>,
}

const OUTPUT_LIMIT: usize = 8 * 1024 * 1024;
const ERROR_LIMIT: usize = 64 * 1024;

fn drain(pipe: &mut Option<impl Read>, bytes: &mut Vec<u8>, limit: usize) -> Result<()> {
    let Some(reader) = pipe else { return Ok(()) };
    let mut buffer = [0; 16384];
    match reader.read(&mut buffer) {
        Ok(0) => *pipe = None,
        Ok(count) => bytes.extend_from_slice(&buffer[..count.min(limit - bytes.len())]),
        Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::Interrupted) => (),
        Err(e) => return Err(e.into()),
    }
    Ok(())
}

fn communicate(
    child: &mut Child,
    mut input: &[u8],
    deadline: Option<Instant>,
) -> Result<(Vec<u8>, Vec<u8>)> {
    let pid = pidfd_open(Pid::from_child(child), PidfdFlags::empty())?;
    let mut exited = false;
    let mut stdout = Vec::new();
    let mut stderr = Vec::new();
    if let Some(pipe) = &child.stdin {
        ioctl_fionbio(pipe, true)?;
    }
    if let Some(pipe) = &child.stdout {
        ioctl_fionbio(pipe, true)?;
    }
    if let Some(pipe) = &child.stderr {
        ioctl_fionbio(pipe, true)?;
    }

    while !exited || child.stdout.is_some() || child.stderr.is_some() {
        let mut fds = Vec::with_capacity(4);
        if !exited {
            fds.push(PollFd::new(&pid, PollFlags::IN));
        }
        if let Some(pipe) = &child.stdin {
            fds.push(PollFd::new(pipe, PollFlags::OUT));
        }
        if let Some(pipe) = &child.stdout {
            fds.push(PollFd::new(pipe, PollFlags::IN));
        }
        if let Some(pipe) = &child.stderr {
            fds.push(PollFd::new(pipe, PollFlags::IN));
        }
        let remaining = deadline
            .map(|end| {
                let time = end
                    .checked_duration_since(Instant::now())
                    .context("timed out")?;
                Ok::<_, anyhow::Error>(Timespec::try_from(time)?)
            })
            .transpose()?;
        match poll(&mut fds, remaining.as_ref()) {
            Ok(0) => bail!("timed out"),
            Err(Errno::INTR) => continue,
            Err(e) => return Err(e.into()),
            Ok(_) => (),
        }
        if !exited && !fds[0].revents().is_empty() {
            exited = true;
            child.stdin = None;
        }
        if let Some(pipe) = &mut child.stdin {
            match pipe.write(input) {
                Ok(n) => input = &input[n..],
                Err(e) if e.kind() == ErrorKind::BrokenPipe => input = &[],
                Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::Interrupted) => (),
                Err(e) => return Err(e.into()),
            }
            if input.is_empty() {
                child.stdin = None;
            }
        }
        drain(&mut child.stdout, &mut stdout, OUTPUT_LIMIT + 1)?;
        drain(&mut child.stderr, &mut stderr, ERROR_LIMIT)?;
        ensure!(
            stdout.len() <= OUTPUT_LIMIT,
            "output exceeded {OUTPUT_LIMIT} bytes"
        );
    }
    Ok((stdout, stderr))
}

impl Tool {
    pub fn new(program: &str) -> Self {
        let mut command = Command::new(program);
        command.env("LC_ALL", "C.UTF-8").env("SYSTEMD_COLORS", "0");
        Self {
            command,
            input: None,
            limit: Some(USUAL_LIMIT),
            tolerated: None,
        }
    }

    pub fn unhurried(mut self) -> Self {
        self.limit = None;
        self
    }

    /// Counts this exit code as success too.
    pub fn tolerating(mut self, code: i32) -> Self {
        self.tolerated = Some(code);
        self
    }

    pub fn arg(mut self, arg: impl AsRef<OsStr>) -> Self {
        self.command.arg(arg);
        self
    }

    pub fn args<I, S>(mut self, args: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: AsRef<OsStr>,
    {
        self.command.args(args);
        self
    }

    pub fn env(mut self, key: &str, value: impl AsRef<OsStr>) -> Self {
        self.command.env(key, value);
        self
    }

    pub fn input(mut self, secret: &Secret) -> Self {
        self.input = Some(secret.clone());
        self
    }

    pub fn output(self) -> Result<String> {
        self.output_bytes()
            .map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
    }

    pub fn output_bytes(self) -> Result<Vec<u8>> {
        self.run(Stdio::piped())
    }

    fn run(mut self, stdout: Stdio) -> Result<Vec<u8>> {
        let name = self.command.get_program().to_string_lossy().into_owned();
        let deadline = self.limit.map(|limit| Instant::now() + limit);
        let input = self.input.as_ref().map_or(&[][..], Secret::bytes);
        let mut child = self
            .command
            .process_group(0)
            .stdin(if input.is_empty() {
                Stdio::null()
            } else {
                Stdio::piped()
            })
            .stdout(stdout)
            .stderr(Stdio::piped())
            .spawn()
            .with_context(|| format!("{name} couldn't be started"))?;
        let result = communicate(&mut child, input, deadline);
        if result.is_err() && kill_process_group(Pid::from_child(&child), Signal::KILL).is_err() {
            let _ = child.kill();
        }
        let status = child.wait()?;
        let (stdout, stderr) = result.with_context(|| format!("{name} failed"))?;
        if !status.success()
            && !status
                .code()
                .is_some_and(|code| self.tolerated == Some(code))
        {
            let message = String::from_utf8_lossy(&stderr);
            bail!("{name} failed: {}", message.trim());
        }
        Ok(stdout)
    }

    pub fn status(self) -> Result<()> {
        self.run(Stdio::null()).map(drop)
    }

    pub fn succeeds(self) -> bool {
        self.status().is_ok()
    }
}
