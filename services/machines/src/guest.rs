//! Talking to the guest agent inside a machine over vsock.

use std::sync::Arc;

use anyhow::{Context, Result, anyhow, bail};
use luft_machines::guest::{Asking, Frame, PORT, Request, exit_code, header, parse_header};
use luft_machines::types::Command;
use tokio::fs::File;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, ReadHalf, WriteHalf};
use tokio_vsock::{VsockAddr, VsockStream};

use crate::qemu::run::Run;

const CHUNK: usize = 64 * 1024;

type Reader = ReadHalf<VsockStream>;
type Writer = WriteHalf<VsockStream>;

async fn ask(run: &Run, request: Request) -> Result<(Reader, Writer)> {
    if !*run.ready.borrow() {
        return Err(crate::error::not_now(
            "The machine's guest agent isn't answering yet. Wait until it's ready.",
        ));
    }
    let stream = VsockStream::connect(VsockAddr::new(run.cid, PORT))
        .await
        .context("The machine's guest agent didn't answer")?;
    let (reader, mut writer) = tokio::io::split(stream);
    let mut line = serde_json::to_string(&Asking {
        token: run.token.clone(),
        request,
    })?;
    line.push('\n');
    writer.write_all(line.as_bytes()).await?;
    Ok((reader, writer))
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
    let answer = loop {
        match receive(&mut reader).await? {
            (Frame::Stdout, data) => {
                stdout.write_all(&data).await?;
                stdout.flush().await?;
            }
            (Frame::Stderr, data) => {
                stderr.write_all(&data).await?;
                stderr.flush().await?;
            }
            (Frame::End, data) => {
                break exit_code(&data).context("The guest agent sent no exit code");
            }
            (Frame::Error, data) => break Err(refused(&data)),
            (Frame::Data, _) => bail!("The guest agent sent something unexpected"),
        }
    };
    feeding.abort();
    answer
}

/// Sets the machine's clock to this computer's after it woke or started
/// from a template, where it would otherwise still be at the moment it was saved.
pub async fn catch_up_clock(machine: Arc<Run>) {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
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
