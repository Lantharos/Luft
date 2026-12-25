//! Luft's guest agent. systemd hands it each vsock connection from the
//! computer running the machine as standard input and output; it runs the
//! command or moves the file asked for, once the caller shows the token
//! QEMU passed this machine.

use std::ffi::CString;
use std::fs::{self, File, OpenOptions};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::os::unix::fs::OpenOptionsExt;
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, ExitCode, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;

use luft_machines::guest::{Asking, Frame, READY_PORT, Request, TOKEN, read_frame, write_frame};

const CHUNK: usize = 64 * 1024;

type Writer = Arc<Mutex<File>>;

fn token() -> Option<String> {
    let file = Path::new("/sys/firmware/qemu_fw_cfg/by_name")
        .join(TOKEN)
        .join("raw");
    let token = fs::read_to_string(file).ok()?.trim().to_owned();
    (!token.is_empty()).then_some(token)
}

fn same(left: &str, right: &str) -> bool {
    left.len() == right.len()
        && left
            .bytes()
            .zip(right.bytes())
            .fold(0, |difference, (a, b)| difference | (a ^ b))
            == 0
}

fn send(writer: &Writer, frame: Frame, data: &[u8]) -> io::Result<()> {
    write_frame(&mut *writer.lock().unwrap(), frame, data)
}

fn failed(writer: &Writer, error: &io::Error) -> io::Result<()> {
    send(writer, Frame::Error, error.to_string().as_bytes())
}

fn pump(mut from: impl Read, writer: Writer, frame: Frame) -> io::Result<()> {
    let mut buffer = vec![0; CHUNK];
    loop {
        let count = from.read(&mut buffer)?;
        if count == 0 {
            return Ok(());
        }
        send(&writer, frame, &buffer[..count])?;
    }
}

/// A handle on the command that stays its own after it exits and its
/// process id is reused.
struct Pidfd(OwnedFd);

impl Pidfd {
    fn of(child: &Child) -> io::Result<Self> {
        // SAFETY: pidfd_open takes a process id and flags and returns a new fd.
        let fd = unsafe { libc::syscall(libc::SYS_pidfd_open, child.id(), 0) };
        if fd < 0 {
            return Err(io::Error::last_os_error());
        }
        // SAFETY: the syscall returned a fresh fd that nothing else owns.
        Ok(Self(unsafe { OwnedFd::from_raw_fd(fd as i32) }))
    }

    fn kill(&self) {
        // SAFETY: the fd is a pidfd, and a null siginfo sends a plain signal.
        unsafe {
            libc::syscall(
                libc::SYS_pidfd_send_signal,
                self.0.as_raw_fd(),
                libc::SIGKILL,
                std::ptr::null::<libc::siginfo_t>(),
                0,
            );
        }
    }
}

/// Feeds what the caller sends to the command's standard input, and stops
/// the command when the caller goes away.
fn feed(mut reader: impl Read, mut stdin: ChildStdin, child: Pidfd) {
    loop {
        match read_frame(&mut reader) {
            Ok((Frame::Data, data)) => {
                if stdin.write_all(&data).is_err() {
                    break;
                }
            }
            Ok((Frame::End, _)) => break,
            _ => {
                child.kill();
                return;
            }
        }
    }
    drop(stdin);
    let mut rest = [0; 1];
    if !matches!(reader.read(&mut rest), Ok(count) if count > 0) {
        child.kill();
    }
}

struct Account {
    uid: u32,
    gid: u32,
    groups: Vec<libc::gid_t>,
    name: CString,
    home: String,
}

fn groups_of(name: &CString, gid: libc::gid_t) -> io::Result<Vec<libc::gid_t>> {
    let mut count: libc::c_int = 32;
    let mut groups = vec![0 as libc::gid_t; count as usize];
    loop {
        // SAFETY: name is NUL-terminated and groups has capacity `count`.
        let status =
            unsafe { libc::getgrouplist(name.as_ptr(), gid, groups.as_mut_ptr(), &mut count) };
        if status >= 0 {
            groups.truncate(count as usize);
            return Ok(groups);
        }
        if count <= 0 || count > 65536 {
            return Err(io::Error::other("could not read supplementary groups"));
        }
        groups.resize(count as usize, 0);
    }
}

fn account(name: &str) -> io::Result<Account> {
    let wanted = CString::new(name).map_err(io::Error::other)?;
    // SAFETY: getpwnam returns a pointer into static storage that stays valid
    // until the next call, and this process makes no other.
    let entry = unsafe { libc::getpwnam(wanted.as_ptr()) };
    if entry.is_null() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            format!("There's no account called {name}"),
        ));
    }
    // SAFETY: entry is non-null and points at a passwd record from getpwnam.
    let entry = unsafe { &*entry };
    // SAFETY: pw_dir is a NUL-terminated string in that record.
    let home = unsafe { std::ffi::CStr::from_ptr(entry.pw_dir) };
    let uid = entry.pw_uid;
    let gid = entry.pw_gid;
    let groups = groups_of(&wanted, gid)?;
    Ok(Account {
        uid,
        gid,
        groups,
        name: wanted,
        home: home.to_string_lossy().into_owned(),
    })
}

fn as_account(command: &mut Command, account: Account) {
    let runtime = format!("/run/user/{}", account.uid);
    command
        .env("HOME", &account.home)
        .env("USER", account.name.to_string_lossy().as_ref())
        .env("LOGNAME", account.name.to_string_lossy().as_ref())
        .env("XDG_RUNTIME_DIR", &runtime)
        .env(
            "DBUS_SESSION_BUS_ADDRESS",
            format!("unix:path={runtime}/bus"),
        )
        .current_dir(&account.home);
    if Path::new(&runtime).join("wayland-0").exists() {
        command.env("WAYLAND_DISPLAY", "wayland-0");
    }
    let Account {
        uid, gid, groups, ..
    } = account;
    // SAFETY: only async-signal-safe calls run between fork and exec.
    unsafe {
        command.pre_exec(move || {
            if libc::setgroups(groups.len(), groups.as_ptr()) != 0
                || libc::setgid(gid) != 0
                || libc::setuid(uid) != 0
            {
                return Err(io::Error::last_os_error());
            }
            Ok(())
        });
    }
}

fn run(
    command: &luft_machines::types::Command,
    reader: impl Read + Send + 'static,
    writer: &Writer,
) -> io::Result<()> {
    let Some((program, arguments)) = command.argv.split_first() else {
        return failed(writer, &io::Error::other("There's no command to run"));
    };
    let mut process = Command::new(program);
    process
        .args(arguments)
        .envs(command.env.iter().map(|(name, value)| (name, value)))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(user) = &command.user {
        match account(user) {
            Ok(account) => as_account(&mut process, account),
            Err(error) => return failed(writer, &error),
        }
    }
    if let Some(cwd) = &command.cwd {
        process.current_dir(cwd);
    }
    let mut child = match process.spawn() {
        Ok(child) => child,
        Err(error) => return failed(writer, &error),
    };
    let pidfd = Pidfd::of(&child)?;
    let stdin = child.stdin.take().expect("stdin is piped");
    let stdout = child.stdout.take().expect("stdout is piped");
    let stderr = child.stderr.take().expect("stderr is piped");
    let out = {
        let writer = writer.clone();
        thread::spawn(move || pump(stdout, writer, Frame::Stdout))
    };
    let err = {
        let writer = writer.clone();
        thread::spawn(move || pump(stderr, writer, Frame::Stderr))
    };
    thread::spawn(move || feed(reader, stdin, pidfd));
    let _ = out.join();
    let _ = err.join();
    let status = child.wait()?;
    let code = status
        .code()
        .unwrap_or_else(|| 128 + status.signal().unwrap_or(0));
    send(writer, Frame::End, &code.to_le_bytes())
}

fn read_file(path: &str, writer: &Writer) -> io::Result<()> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) => return failed(writer, &error),
    };
    match pump(file, writer.clone(), Frame::Data) {
        Ok(()) => send(writer, Frame::End, &0i32.to_le_bytes()),
        Err(error) => failed(writer, &error),
    }
}

fn write_file(path: &str, mode: u32, mut reader: impl Read, writer: &Writer) -> io::Result<()> {
    let partial = format!("{path}.luft-partial");
    let mut file = match OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(mode)
        .open(&partial)
    {
        Ok(file) => file,
        Err(error) => return failed(writer, &error),
    };
    let written = (|| {
        loop {
            match read_frame(&mut reader)? {
                (Frame::Data, data) => file.write_all(&data)?,
                (Frame::End, _) => return file.sync_all(),
                _ => return Err(io::Error::other("unexpected frame")),
            }
        }
    })();
    if let Err(error) = written {
        drop(file);
        let _ = fs::remove_file(&partial);
        return failed(writer, &error);
    }
    match fs::rename(&partial, path) {
        Ok(()) => send(writer, Frame::End, &0i32.to_le_bytes()),
        Err(error) => failed(writer, &error),
    }
}

fn serve() -> io::Result<()> {
    // SAFETY: systemd hands this process the connection as fds 0 and 1,
    // which nothing else here owns.
    let (input, output) = unsafe { (File::from_raw_fd(0), File::from_raw_fd(1)) };
    let writer: Writer = Arc::new(Mutex::new(output));
    const MAX_REQUEST: u64 = 1024 * 1024;
    let mut reader = BufReader::new(input);
    let mut line = String::new();
    let read = reader.by_ref().take(MAX_REQUEST + 1).read_line(&mut line)?;
    if (read as u64) > MAX_REQUEST {
        return failed(&writer, &io::Error::other("The request is too large"));
    }
    let asking: Asking = serde_json::from_str(&line).map_err(io::Error::other)?;
    if !token().is_some_and(|token| same(&token, &asking.token)) {
        return failed(&writer, &io::Error::other("The token doesn't match"));
    }
    match asking.request {
        Request::Ping => send(&writer, Frame::End, &0i32.to_le_bytes()),
        Request::Run { command } => run(&command, reader, &writer),
        Request::Read { path } => read_file(&path, &writer),
        Request::Write { path, mode } => write_file(&path, mode, reader, &writer),
        Request::Clock { .. }
        | Request::Apps
        | Request::Launch { .. }
        | Request::Windows
        | Request::Seamless => failed(
            &writer,
            &io::Error::other("Only Windows machines answer that"),
        ),
    }
}

/// Tells the computer running this machine that it has started, by opening
/// the port QEMU watches. Machines that QEMU didn't give one aren't Luft's.
fn ready() -> io::Result<()> {
    match OpenOptions::new()
        .write(true)
        .open(Path::new("/dev/virtio-ports").join(READY_PORT))
    {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        opened => opened.map(drop),
    }
}

fn main() -> ExitCode {
    let done = match std::env::args().nth(1).as_deref() {
        Some("serve") => serve(),
        Some("ready") => ready(),
        _ => {
            eprintln!("Usage: luft-guest serve|ready");
            return ExitCode::from(2);
        }
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
