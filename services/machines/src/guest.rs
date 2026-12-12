//! Talking to the guest agent inside a machine over vsock.

use std::os::fd::{FromRawFd, IntoRawFd, OwnedFd};
use std::sync::Arc;

use anyhow::{Context, Result, anyhow, bail};
use luft_machines::guest::{
    Asking, Frame, MemoryNeed, PORT, Request, exit_code, header, parse_header,
};
use luft_machines::types::{App, Command, Kind};
use tokio::fs::File;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, ReadHalf, WriteHalf};
use tokio_vsock::{VsockAddr, VsockStream};

use crate::qemu::run::Run;

const CHUNK: usize = 64 * 1024;

type Reader = ReadHalf<VsockStream>;
type Writer = WriteHalf<VsockStream>;

async fn connect(run: &Run, request: Request) -> Result<VsockStream> {
    if !*run.ready.borrow() {
        return Err(crate::error::not_now(
            "The machine's guest agent isn't answering yet. Wait until it's ready.",
        ));
    }
    let mut stream = VsockStream::connect(VsockAddr::new(run.cid, PORT))
        .await
        .context("The machine's guest agent didn't answer")?;
    let mut line = serde_json::to_string(&Asking {
        token: run.token.clone(),
        request,
    })?;
    line.push('\n');
    stream.write_all(line.as_bytes()).await?;
    Ok(stream)
}

async fn ask(run: &Run, request: Request) -> Result<(Reader, Writer)> {
    Ok(tokio::io::split(connect(run, request).await?))
}

async fn send(writer: &mut (impl AsyncWrite + Unpin), frame: Frame, data: &[u8]) -> Result<()> {
    writer.write_all(&header(frame, data.len())).await?;
    writer.write_all(data).await?;
    Ok(())
}

async fn receive(reader: &mut (impl AsyncRead + Unpin)) -> Result<(Frame, Vec<u8>)> {
    let mut bytes = [0; 5];
    reader
        .read_exact(&mut bytes)
        .await
        .context("The guest agent hung up")?;
    let (frame, length) = parse_header(bytes)?;
    let mut data = vec![0; length as usize];
    reader.read_exact(&mut data).await?;
    Ok((frame, data))
}

fn refused(data: &[u8]) -> anyhow::Error {
    anyhow!("{}", String::from_utf8_lossy(data))
}

async fn stream(mut from: impl AsyncRead + Unpin, writer: &mut Writer) -> Result<()> {
    let mut buffer = vec![0; CHUNK];
    loop {
        let count = from.read(&mut buffer).await?;
        if count == 0 {
            return send(writer, Frame::End, &[]).await;
        }
        send(writer, Frame::Data, &buffer[..count]).await?;
    }
}

/// Runs a command, with its output written to `stdout` and `stderr` as it
/// comes, and returns its exit code.
pub async fn run(
    machine: &Run,
    command: Command,
    stdin: File,
    mut stdout: impl AsyncWrite + Unpin,
    mut stderr: impl AsyncWrite + Unpin,
) -> Result<i32> {
    let (mut reader, mut writer) = ask(machine, Request::Run { command }).await?;
    let feeding = tokio::spawn(async move {
        let _ = stream(stdin, &mut writer).await;
        writer
    });
    let answer = output(&mut reader, &mut stdout, &mut stderr).await;
    feeding.abort();
    answer
}

/// Writes a command's output as it comes and returns its exit code.
async fn output(
    reader: &mut Reader,
    stdout: &mut (impl AsyncWrite + Unpin),
    stderr: &mut (impl AsyncWrite + Unpin),
) -> Result<i32> {
    loop {
        match receive(reader).await? {
            (Frame::Stdout, data) => {
                stdout.write_all(&data).await?;
                stdout.flush().await?;
            }
            (Frame::Stderr, data) => {
                stderr.write_all(&data).await?;
                stderr.flush().await?;
            }
            (Frame::End, data) => {
                return exit_code(&data).context("The guest agent sent no exit code");
            }
            (Frame::Error, data) => return Err(refused(&data)),
            (Frame::Data, _) => bail!("The guest agent sent something unexpected"),
        }
    }
}

/// Sets the machine's clock to this computer's after it woke or started
/// from a template, where it would otherwise still be at the moment it was saved.
pub async fn catch_up_clock(machine: Arc<Run>, kind: Kind) {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    if kind == Kind::Windows {
        let unix_ms = i64::try_from(now.as_millis()).unwrap_or(i64::MAX);
        let _ = done(&machine, Request::Clock { unix_ms }).await;
        return;
    }
    let command = Command {
        argv: vec![
            "date".to_owned(),
            "--utc".to_owned(),
            "--set".to_owned(),
            format!("@{}.{:09}", now.as_secs(), now.subsec_nanos()),
        ],
        ..Command::default()
    };
    let _ = quietly(&machine, command).await;
}

/// Runs a command whose output nobody needs, for its exit code.
pub async fn quietly(machine: &Run, command: Command) -> Result<i32> {
    let stdin = File::open("/dev/null").await?;
    run(
        machine,
        command,
        stdin,
        tokio::io::sink(),
        tokio::io::sink(),
    )
    .await
}

pub async fn copy_in(machine: &Run, source: File, path: String, mode: u32) -> Result<()> {
    let (mut reader, mut writer) = ask(machine, Request::Write { path, mode }).await?;
    stream(source, &mut writer).await?;
    match receive(&mut reader).await? {
        (Frame::End, _) => Ok(()),
        (_, data) => Err(refused(&data)),
    }
}

pub async fn copy_out(machine: &Run, path: String, mut target: File) -> Result<()> {
    let (mut reader, _writer) = ask(machine, Request::Read { path }).await?;
    loop {
        match receive(&mut reader).await? {
            (Frame::Data, data) => target.write_all(&data).await?,
            (Frame::End, _) => return Ok(target.flush().await?),
            (_, data) => return Err(refused(&data)),
        }
    }
}

async fn done(machine: &Run, request: Request) -> Result<()> {
    let (mut reader, _writer) = ask(machine, request).await?;
    match receive(&mut reader).await? {
        (Frame::End, _) => Ok(()),
        (_, data) => Err(refused(&data)),
    }
}

/// The apps installed in a Windows machine, with their icons.
pub async fn apps(machine: &Run) -> Result<Vec<App>> {
    let (mut reader, _writer) = ask(machine, Request::Apps).await?;
    let mut lines = Vec::new();
    loop {
        match receive(&mut reader).await? {
            (Frame::Data, data) => lines.extend(data),
            (Frame::End, _) => break,
            (_, data) => return Err(refused(&data)),
        }
    }
    lines
        .split(|byte| *byte == b'\n')
        .filter(|line| !line.is_empty())
        .map(|line| {
            serde_json::from_slice(line).context("The guest agent sent an app it couldn't describe")
        })
        .collect()
}

pub async fn launch(machine: &Run, app: String) -> Result<()> {
    done(machine, Request::Launch { app }).await
}

/// Writes what happens to a Windows machine's windows to `target`, one
/// event per line, starting with the windows already open, until either
/// side hangs up.
pub async fn windows(machine: &Run, mut target: File) -> Result<()> {
    let (mut reader, writer) = ask(machine, Request::Windows).await?;
    tokio::spawn(async move {
        let _writer = writer;
        while let Ok((Frame::Data, data)) = receive(&mut reader).await {
            if target.write_all(&data).await.is_err() || target.flush().await.is_err() {
                break;
            }
        }
    });
    Ok(())
}

/// A connection to the agent's seamless windows in the session of whoever
/// is signed in to a Windows machine, for the helper that shows them.
pub async fn seamless(machine: &Run) -> Result<OwnedFd> {
    let stream = connect(machine, Request::Seamless).await?;
    // SAFETY: the stream gives up its descriptor, which nothing else owns.
    Ok(unsafe { OwnedFd::from_raw_fd(stream.into_raw_fd()) })
}

/// What Windows needs of its memory, as its guest agent says each time it changes.
pub struct Needs {
    reader: Reader,
    _writer: Writer,
    lines: Vec<u8>,
}

impl Needs {
    pub async fn next(&mut self) -> Result<MemoryNeed> {
        loop {
            if let Some(end) = self.lines.iter().position(|byte| *byte == b'\n') {
                let line: Vec<u8> = self.lines.drain(..=end).collect();
                return serde_json::from_slice(&line[..end])
                    .context("The guest agent sent a memory need it couldn't describe");
            }
            match receive(&mut self.reader).await? {
                (Frame::Data, data) => self.lines.extend(data),
                (Frame::End, _) => bail!("The guest agent stopped saying what memory it needs"),
                (_, data) => return Err(refused(&data)),
            }
        }
    }
}

pub async fn memory(machine: &Run) -> Result<Needs> {
    let (reader, writer) = ask(machine, Request::Memory).await?;
    Ok(Needs {
        reader,
        _writer: writer,
        lines: Vec::new(),
    })
}
