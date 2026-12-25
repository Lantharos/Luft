//! The stream to the guest agent's seamless session: framed JSON lines
//! both ways, read on a thread of its own and handed to the event loop.

use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::UnixStream;

use anyhow::{Context, Result, bail};
use luft_machines::guest::{Frame, header, parse_header};
use luft_machines::seamless::{FromGuest, FromHost};
use smithay_client_toolkit::reexports::calloop::channel::{self, Channel};

const CHUNK: usize = 64 * 1024;

pub struct Guest {
    stream: UnixStream,
}

impl Guest {
    /// Starts reading the stream; what the guest says arrives on the channel,
    /// which closes when the guest hangs up.
    pub fn open(stream: UnixStream) -> Result<(Self, Channel<FromGuest>)> {
        stream.set_nonblocking(false)?;
        let (sender, receiver) = channel::channel();
        let reader = stream.try_clone()?;
        std::thread::spawn(move || {
            const MAX_LINE: u64 = 16 * 1024 * 1024;
            let mut reader = BufReader::new(Frames {
                stream: reader,
                left: 0,
            });
            let mut line = String::new();
            loop {
                line.clear();
                match reader.by_ref().take(MAX_LINE + 1).read_line(&mut line) {
                    Ok(0) => break,
                    Ok(read) if (read as u64) <= MAX_LINE => match serde_json::from_str(&line) {
                        Ok(message) => {
                            if sender.send(message).is_err() {
                                break;
                            }
                        }
                        Err(error) => eprintln!("The guest said something unknown: {error}"),
                    },
                    Ok(_) => {
                        eprintln!("The guest sent an oversized message");
                        break;
                    }
                    Err(_) => break,
                }
            }
        });
        Ok((Self { stream }, receiver))
    }

    pub fn say(&mut self, message: &FromHost) {
        let mut line = serde_json::to_vec(message).expect("messages always serialize");
        line.push(b'\n');
        let sent = line.chunks(CHUNK).try_for_each(|chunk| {
            self.stream
                .write_all(&header(Frame::Data, chunk.len()))
                .and_then(|()| self.stream.write_all(chunk))
        });
        if let Err(error) = sent {
            eprintln!("The guest can't be reached: {error}");
            std::process::exit(1);
        }
    }
}

/// The data frames of the stream as one byte stream, ending at the end
/// frame or an error.
struct Frames {
    stream: UnixStream,
    left: usize,
}

impl Frames {
    fn next_frame(&mut self) -> Result<bool> {
        let mut bytes = [0; 5];
        self.stream.read_exact(&mut bytes)?;
        let (frame, length) = parse_header(bytes)?;
        match frame {
            Frame::Data => {
                self.left = length as usize;
                Ok(true)
            }
            Frame::End => Ok(false),
            _ => {
                let mut message = vec![0; length as usize];
                self.stream.read_exact(&mut message)?;
                bail!("{}", String::from_utf8_lossy(&message))
            }
        }
    }
}

impl Read for Frames {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        while self.left == 0 {
            match self.next_frame().context("The guest's windows ended") {
                Ok(true) => {}
                Ok(false) => return Ok(0),
                Err(error) => {
                    eprintln!("{error:#}");
                    return Ok(0);
                }
            }
        }
        let wanted = buffer.len().min(self.left);
        let read = self.stream.read(&mut buffer[..wanted])?;
        self.left -= read;
        Ok(read)
    }
}
