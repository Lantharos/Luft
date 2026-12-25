//! One connection from the machines service: the request on its first line,
//! once the token matches, then frames until it's answered.

use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, Mutex};
use std::thread;

use luft_machines::guest::{Asking, Frame, Request, read_frame, write_frame};
use luft_machines::types::Command;
use windows::Win32::Foundation::{FILETIME, SYSTEMTIME};
use windows::Win32::System::SystemInformation::{GetSystemFirmwareTable, RSMB, SetSystemTime};
use windows::Win32::System::Time::FileTimeToSystemTime;

use super::process::{self, Child, User};
use crate::{path, smbios};

const CHUNK: usize = 64 * 1024;
const UNIX_EPOCH_IN_FILETIME: i64 = 116_444_736_000_000_000;

struct Link {
    stream: TcpStream,
    writing: Mutex<()>,
}

#[derive(Clone)]
struct Writer(Arc<Link>);

impl Writer {
    fn send(&self, frame: Frame, data: &[u8]) -> io::Result<()> {
        let _held = self.0.writing.lock().unwrap();
        write_frame(&mut &self.0.stream, frame, data)
    }

    fn failed(&self, error: &io::Error) -> io::Result<()> {
        self.send(Frame::Error, error.to_string().as_bytes())
    }

    fn done(&self) -> io::Result<()> {
        self.send(Frame::End, &0i32.to_le_bytes())
    }
}

struct Reader(Arc<Link>);

impl Read for Reader {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        (&self.0.stream).read(buffer)
    }
}

fn token() -> Option<String> {
    // SAFETY: asking with no buffer returns the size, then the table is
    // written into a buffer of that size.
    unsafe {
        let size = GetSystemFirmwareTable(RSMB, 0, None);
        let mut raw = vec![0; size as usize];
        let written = GetSystemFirmwareTable(RSMB, 0, Some(&mut raw));
        raw.truncate(written as usize);
        smbios::token(&raw)
    }
}

fn same(left: &str, right: &str) -> bool {
    left.len() == right.len()
        && left
            .bytes()
            .zip(right.bytes())
            .fold(0, |difference, (a, b)| difference | (a ^ b))
            == 0
}

fn pump(mut from: impl Read, writer: &Writer, frame: Frame) -> io::Result<()> {
    let mut buffer = vec![0; CHUNK];
    loop {
        match from.read(&mut buffer) {
            Ok(0) | Err(_) => return Ok(()),
            Ok(count) => writer.send(frame, &buffer[..count])?,
        }
    }
}

/// Feeds what the caller sends to the program's standard input, and stops
/// the program when the caller goes away before it finished.
fn feed(mut reader: impl Read, mut stdin: File, stopper: process::Stopper) {
    loop {
        match read_frame(&mut reader) {
            Ok((Frame::Data, data)) => {
                if stdin.write_all(&data).is_err() {
                    break;
                }
            }
            Ok((Frame::End, _)) => break,
            _ => return stopper.stop(),
        }
    }
    drop(stdin);
    let mut rest = [0; 1];
    if !matches!(reader.read(&mut rest), Ok(count) if count > 0) {
        stopper.stop();
    }
}

/// Streams a program's output back and ends with its exit code.
fn follow(child: Child, reader: impl Read + Send + 'static, writer: &Writer) -> io::Result<()> {
    let (stdout, stderr) = (child.stdout.try_clone()?, child.stderr.try_clone()?);
    let out = {
        let writer = writer.clone();
        thread::spawn(move || pump(stdout, &writer, Frame::Stdout))
    };
    let err = {
        let writer = writer.clone();
        thread::spawn(move || pump(stderr, &writer, Frame::Stderr))
    };
    let stopper = child.stopper()?;
    let stdin = child.stdin.try_clone()?;
    thread::spawn(move || feed(reader, stdin, stopper));
    let _ = out.join();
    let _ = err.join();
    let code = child.wait()?;
    writer.send(Frame::End, &code.to_le_bytes())
}

fn run(command: &Command, reader: impl Read + Send + 'static, writer: &Writer) -> io::Result<()> {
    let user = match &command.user {
        Some(name) => match User::signed_in() {
            Ok(user) if user.name.eq_ignore_ascii_case(name) => Some(user),
            Ok(_) => return writer.failed(&io::Error::other(format!("{name} isn't signed in"))),
            Err(error) => return writer.failed(&error),
        },
        None => None,
    };
    match process::spawn(
        &command.argv,
        &command.env,
        command.cwd.as_deref(),
        user.as_ref(),
    ) {
        Ok(child) => follow(child, reader, writer),
        Err(error) => writer.failed(&error),
    }
}

/// Runs this program again in the session of whoever is signed in, for
/// what only works on their desktop.
fn in_session(
    arguments: &[&str],
    reader: impl Read + Send + 'static,
    writer: &Writer,
) -> io::Result<()> {
    let spawned = User::signed_in().and_then(|user| {
        let mut argv = vec![
            std::env::current_exe()?.to_string_lossy().into_owned(),
            "session".to_owned(),
        ];
        argv.extend(arguments.iter().map(|argument| (*argument).to_owned()));
        process::spawn(&argv, &[], None, Some(&user))
    });
    let child = match spawned {
        Ok(child) => child,
        Err(error) => return writer.failed(&error),
    };
    let stopper = child.stopper()?;
    let stdin = child.stdin.try_clone()?;
    thread::spawn(move || feed(reader, stdin, stopper));
    let mut said = String::new();
    let stderr = child.stderr.try_clone()?;
    let complaint = thread::spawn(move || {
        let mut stderr = stderr;
        let _ = stderr.read_to_string(&mut said);
        said
    });
    pump(&child.stdout, writer, Frame::Data)?;
    let code = child.wait()?;
    let said = complaint.join().unwrap_or_default();
    if code == 0 {
        writer.done()
    } else {
        writer.failed(&io::Error::other(said.trim().to_owned()))
    }
}

fn read_file(path: &str, writer: &Writer) -> io::Result<()> {
    match File::open(path::windows(path)) {
        Ok(file) => {
            pump(file, writer, Frame::Data)?;
            writer.done()
        }
        Err(error) => writer.failed(&error),
    }
}

fn write_file(path: &str, mut reader: impl Read, writer: &Writer) -> io::Result<()> {
    let path = path::windows(path);
    let partial = format!("{path}.luft-partial");
    let mut file = match File::create(&partial) {
        Ok(file) => file,
        Err(error) => return writer.failed(&error),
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
        return writer.failed(&error);
    }
    drop(file);
    match fs::rename(&partial, &path) {
        Ok(()) => writer.done(),
        Err(error) => writer.failed(&error),
    }
}

fn set_clock(unix_ms: i64, writer: &Writer) -> io::Result<()> {
    let ticks = unix_ms * 10_000 + UNIX_EPOCH_IN_FILETIME;
    let time = FILETIME {
        dwLowDateTime: ticks as u32,
        dwHighDateTime: (ticks >> 32) as u32,
    };
    let mut system = SYSTEMTIME::default();
    // SAFETY: both are plain structs for the calls to read and write.
    let set =
        unsafe { FileTimeToSystemTime(&time, &mut system).and_then(|()| SetSystemTime(&system)) };
    match set {
        Ok(()) => writer.done(),
        Err(error) => writer.failed(&error.into()),
    }
}

pub fn connection(stream: TcpStream) -> io::Result<()> {
    let link = Arc::new(Link {
        stream,
        writing: Mutex::new(()),
    });
    let writer = Writer(link.clone());
    let mut reader = BufReader::new(Reader(link));
    let mut line = String::new();
    reader.read_line(&mut line)?;
    let asking: Asking = serde_json::from_str(&line).map_err(io::Error::other)?;
    if !token().is_some_and(|token| same(&token, &asking.token)) {
        return writer.failed(&io::Error::other("The token doesn't match"));
    }
    match asking.request {
        Request::Ping => writer.done(),
        Request::Run { command } => run(&command, reader, &writer),
        Request::Read { path } => read_file(&path, &writer),
        Request::Write { path, .. } => write_file(&path, reader, &writer),
        Request::Clock { unix_ms } => set_clock(unix_ms, &writer),
        Request::Apps => in_session(&["apps"], reader, &writer),
        Request::Launch { app } => in_session(&["launch", &app], reader, &writer),
        Request::Windows => in_session(&["windows"], reader, &writer),
        Request::Seamless => in_session(&["seamless"], reader, &writer),
    }
}
