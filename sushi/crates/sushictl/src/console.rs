use std::collections::HashSet;
use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::process::ExitCode;

use luft_recovery_key::LONGEST_WORD;
use rustix::event::{PollFd, PollFlags, poll};
use rustix::termios::{self, LocalModes, OptionalActions, Termios};
use sushi::ipc::password::{PasswordRequests, Request, Secret, Tidied};

const CONSOLE: &str = "/dev/console";
const VCONSOLE: &str = "/etc/vconsole.conf";
const ENTER: [u8; 2] = *b"\r\n";
const ERASE: [u8; 2] = [0x7f, 0x08];
const ERASE_ALL: u8 = 0x15;
const CANCEL: u8 = 0x03;
const ESCAPE: u8 = 0x1b;

pub fn run() -> ExitCode {
    let requests = match PasswordRequests::watch() {
        Ok(requests) => requests,
        Err(error) => {
            eprintln!("Couldn't watch for password requests: {error}");
            return ExitCode::FAILURE;
        }
    };
    let mut asked = HashSet::new();
    loop {
        let pending = requests.pending();
        asked.retain(|file| pending.iter().any(|request| &request.file == file));
        for request in pending {
            if asked.insert(request.file.clone())
                && let Err(error) = ask(&request, &requests)
            {
                eprintln!("Couldn't ask on the console: {error}");
            }
        }
        let mut watching = [PollFd::new(&requests, PollFlags::IN)];
        if poll(&mut watching, None).is_ok() {
            requests.changed();
        }
    }
}

struct Console {
    file: File,
    restore: Termios,
}

impl Console {
    fn open() -> io::Result<Self> {
        let file = OpenOptions::new().read(true).write(true).open(CONSOLE)?;
        let restore = termios::tcgetattr(&file)?;
        let mut raw = restore.clone();
        raw.local_modes
            .remove(LocalModes::ICANON | LocalModes::ECHO | LocalModes::ISIG);
        termios::tcsetattr(&file, OptionalActions::Flush, &raw)?;
        Ok(Self { file, restore })
    }

    fn say(&mut self, text: &str) -> io::Result<()> {
        self.file.write_all(text.replace('\n', "\r\n").as_bytes())
    }
}

impl Drop for Console {
    fn drop(&mut self) {
        let _ = termios::tcsetattr(&self.file, OptionalActions::Now, &self.restore);
        let _ = self.file.write_all(b"\r\n");
    }
}

fn keyboard() -> String {
    std::fs::read_to_string(VCONSOLE)
        .ok()
        .and_then(|text| {
            text.lines().find_map(|line| {
                line.strip_prefix("KEYMAP=")
                    .map(|keymap| keymap.trim_matches('"').to_owned())
            })
        })
        .filter(|keymap| !keymap.is_empty())
        .unwrap_or_else(|| "us".to_owned())
}

fn looks_like_passphrase(typed: &[u8]) -> bool {
    !typed.contains(&b' ') && (typed.contains(&b'-') || typed.len() > LONGEST_WORD)
}

fn shown(secret: &Secret) -> String {
    if looks_like_passphrase(secret.bytes()) {
        "*".repeat(secret.characters())
    } else {
        String::from_utf8_lossy(secret.bytes()).into_owned()
    }
}

enum Typed {
    Answer,
    Cancel,
    Gone,
}

fn ask(request: &Request, requests: &PasswordRequests) -> io::Result<()> {
    let mut console = Console::open()?;
    console.say(&format!(
        "\n{}\nKeyboard layout: {}\n",
        request.message,
        keyboard()
    ))?;
    let mut secret = Secret::default();
    loop {
        match read(&mut console, &mut secret, request, requests)? {
            Typed::Gone => return Ok(()),
            Typed::Cancel => return request.cancel(),
            Typed::Answer => match secret.tidy_recovery_key() {
                Tidied::Mistyped => console
                    .say("\nOne of the words isn't right. Check them and press Enter again.\n")?,
                Tidied::Key | Tidied::Passphrase => return request.answer(&secret),
            },
        }
    }
}

fn read(
    console: &mut Console,
    secret: &mut Secret,
    request: &Request,
    requests: &PasswordRequests,
) -> io::Result<Typed> {
    let mut escaped = false;
    let mut pending = Vec::new();
    loop {
        console.say(&format!("\r\x1b[K> {}", shown(secret)))?;
        let (typed, changed) = {
            let mut watching = [
                PollFd::new(&console.file, PollFlags::IN),
                PollFd::new(requests, PollFlags::IN),
            ];
            poll(&mut watching, None)?;
            (
                watching[0].revents().contains(PollFlags::IN),
                watching[1].revents().contains(PollFlags::IN),
            )
        };
        if changed && requests.changed() && !request.is_live() {
            return Ok(Typed::Gone);
        }
        if !typed {
            continue;
        }
        let mut bytes = [0u8; 64];
        let count = console.file.read(&mut bytes)?;
        for &byte in &bytes[..count] {
            if escaped {
                escaped = !(0x40..=0x7e).contains(&byte) || byte == b'[' || byte == b'O';
                continue;
            }
            match byte {
                _ if ENTER.contains(&byte) => {
                    bytes.fill(0);
                    return Ok(Typed::Answer);
                }
                _ if ERASE.contains(&byte) => secret.pop(),
                ERASE_ALL => secret.clear(),
                CANCEL => return Ok(Typed::Cancel),
                ESCAPE => escaped = true,
                _ if byte < 0x20 => {}
                _ => {
                    pending.push(byte);
                    if let Ok(text) = std::str::from_utf8(&pending) {
                        text.chars().for_each(|character| secret.push(character));
                        pending.fill(0);
                        pending.clear();
                    } else if pending.len() >= 4 {
                        pending.clear();
                    }
                }
            }
        }
        bytes.fill(0);
    }
}
