use std::os::fd::{AsFd, OwnedFd};

use zbus::Signature;
use zbus::wire::Endian;
use zbus::wire::serialized::{Context, Data};

const FIXED_HEADER: usize = 16;
const MAXIMUM: usize = 128 << 20;
const PROTOCOL_VERSION: u8 = 1;
const NO_REPLY_EXPECTED: u8 = 0x1;

pub const METHOD_CALL: u8 = 1;
pub const METHOD_RETURN: u8 = 2;
pub const ERROR: u8 = 3;
pub const SIGNAL: u8 = 4;

const PATH: u8 = 1;
const INTERFACE: u8 = 2;
const MEMBER: u8 = 3;
const ERROR_NAME: u8 = 4;
const REPLY_SERIAL: u8 = 5;
const DESTINATION: u8 = 6;
const SENDER: u8 = 7;
const SIGNATURE: u8 = 8;
const UNIX_FDS: u8 = 9;

/// One whole message as it travels, with the file descriptors sent along.
pub struct Frame {
    pub bytes: Vec<u8>,
    pub fds: Vec<OwnedFd>,
}

/// What the relay needs to know about a message: where it goes and what it
/// calls.
#[derive(Default)]
pub struct Header {
    pub kind: u8,
    pub flags: u8,
    pub serial: u32,
    pub reply_serial: u32,
    pub interface: String,
    pub member: String,
    pub destination: String,
    pub error_name: String,
    pub signature: String,
    pub unix_fds: u32,
    body: usize,
    little: bool,
}

fn padded(length: usize, alignment: usize) -> usize {
    length.div_ceil(alignment) * alignment
}

fn word(bytes: &[u8], at: usize, little: bool) -> Option<u32> {
    let raw: [u8; 4] = bytes.get(at..at + 4)?.try_into().ok()?;
    Some(if little {
        u32::from_le_bytes(raw)
    } else {
        u32::from_be_bytes(raw)
    })
}

fn endian(first: u8) -> Option<bool> {
    match first {
        b'l' => Some(true),
        b'B' => Some(false),
        _ => None,
    }
}

/// The length of the message `bytes` starts with, once its fixed header has
/// arrived, or `None` while it hasn't.
pub fn length(bytes: &[u8]) -> Option<Result<usize, String>> {
    if bytes.len() < FIXED_HEADER {
        return None;
    }
    let Some(little) = endian(bytes[0]) else {
        return Some(Err("not a D-Bus message".into()));
    };
    let body = word(bytes, 4, little)? as usize;
    let fields = word(bytes, 12, little)? as usize;
    let total = padded(FIXED_HEADER + fields, 8).saturating_add(body);
    Some(if total > MAXIMUM {
        Err("message too long".into())
    } else {
        Ok(total)
    })
}

struct Fields<'a> {
    bytes: &'a [u8],
    at: usize,
    end: usize,
    little: bool,
}

impl Fields<'_> {
    fn byte(&mut self) -> Option<u8> {
        let byte = *self.bytes.get(self.at)?;
        self.at += 1;
        Some(byte)
    }

    fn text(&mut self, length: usize) -> Option<String> {
        let text = std::str::from_utf8(self.bytes.get(self.at..self.at + length)?).ok()?;
        self.at += length + 1;
        Some(text.to_owned())
    }

    fn value(&mut self, signature: u8) -> Option<Value> {
        match signature {
            b's' | b'o' => {
                self.at = padded(self.at, 4);
                let length = word(self.bytes, self.at, self.little)? as usize;
                self.at += 4;
                self.text(length).map(Value::Text)
            }
            b'g' => {
                let length = self.byte()? as usize;
                self.text(length).map(Value::Text)
            }
            b'u' => {
                self.at = padded(self.at, 4);
                let number = word(self.bytes, self.at, self.little)?;
                self.at += 4;
                Some(Value::Number(number))
            }
            _ => None,
        }
    }

    fn next(&mut self) -> Option<Option<(u8, Value)>> {
        self.at = padded(self.at, 8);
        if self.at >= self.end {
            return Some(None);
        }
        let code = self.byte()?;
        let signature_length = self.byte()?;
        let signature = self.text(signature_length as usize)?;
        let [kind] = signature.as_bytes() else {
            return None;
        };
        Some(Some((code, self.value(*kind)?)))
    }
}

enum Value {
    Text(String),
    Number(u32),
}

pub fn header(bytes: &[u8]) -> Result<Header, String> {
    let malformed = || "malformed message header".to_owned();
    let little = endian(*bytes.first().ok_or_else(malformed)?).ok_or_else(malformed)?;
    let fields_length = word(bytes, 12, little).ok_or_else(malformed)? as usize;
    let mut header = Header {
        kind: bytes[1],
        flags: bytes[2],
        serial: word(bytes, 8, little).ok_or_else(malformed)?,
        body: padded(FIXED_HEADER + fields_length, 8),
        little,
        ..Header::default()
    };
    let mut fields = Fields {
        bytes,
        at: FIXED_HEADER,
        end: FIXED_HEADER + fields_length,
        little,
    };
    while let Some((code, value)) = fields.next().ok_or_else(malformed)? {
        match (code, value) {
            (INTERFACE, Value::Text(text)) => header.interface = text,
            (MEMBER, Value::Text(text)) => header.member = text,
            (DESTINATION, Value::Text(text)) => header.destination = text,
            (REPLY_SERIAL, Value::Number(serial)) => header.reply_serial = serial,
            (ERROR_NAME, Value::Text(text)) => header.error_name = text,
            (SIGNATURE, Value::Text(text)) => header.signature = text,
            (UNIX_FDS, Value::Number(count)) => header.unix_fds = count,
            _ => {}
        }
    }
    Ok(header)
}

/// Takes whole messages off the front of `bytes`, with their descriptors.
pub fn frames(bytes: &mut Vec<u8>, fds: &mut Vec<OwnedFd>) -> Result<Vec<(Header, Frame)>, String> {
    let mut found = Vec::new();
    while let Some(length) = length(bytes) {
        let length = length?;
        if bytes.len() < length {
            break;
        }
        let header = header(&bytes[..length])?;
        let count = (header.unix_fds as usize).min(fds.len());
        let frame = Frame {
            bytes: bytes.drain(..length).collect(),
            fds: fds.drain(..count).collect(),
        };
        found.push((header, frame));
    }
    Ok(found)
}

impl Header {
    pub fn wants_reply(&self) -> bool {
        self.flags & NO_REPLY_EXPECTED == 0
    }

    /// The message's arguments, read as `signature`.
    pub fn body(&self, frame: Frame) -> Data<'static, 'static> {
        let endian = if self.little {
            Endian::Little
        } else {
            Endian::Big
        };
        let bytes = frame.bytes.get(self.body..).unwrap_or_default().to_vec();
        Data::new_fds(bytes, Context::new(endian, 0), frame.fds)
    }
}

/// A message the sandbox writes itself, always little-endian.
pub struct Outgoing<'a> {
    kind: u8,
    flags: u8,
    fields: Vec<(u8, &'a str, FieldValue<'a>)>,
    body: Vec<u8>,
    fds: Vec<OwnedFd>,
}

enum FieldValue<'a> {
    Text(&'a str),
    Number(u32),
}

impl<'a> Outgoing<'a> {
    pub fn reply(to: &Header, sender: &'a str) -> Self {
        Self {
            kind: METHOD_RETURN,
            flags: NO_REPLY_EXPECTED,
            fields: vec![
                (REPLY_SERIAL, "u", FieldValue::Number(to.serial)),
                (SENDER, "s", FieldValue::Text(sender)),
            ],
            body: Vec::new(),
            fds: Vec::new(),
        }
    }

    pub fn error(to: &Header, sender: &'a str, name: &'a str, text: &str) -> Self {
        let mut error = Self {
            kind: ERROR,
            flags: NO_REPLY_EXPECTED,
            fields: vec![
                (REPLY_SERIAL, "u", FieldValue::Number(to.serial)),
                (SENDER, "s", FieldValue::Text(sender)),
                (ERROR_NAME, "s", FieldValue::Text(name)),
            ],
            body: Vec::new(),
            fds: Vec::new(),
        };
        error.set_body("s", &(text,));
        error
    }

    pub fn signal(sender: &'a str, path: &'a str, interface: &'a str, member: &'a str) -> Self {
        Self {
            kind: SIGNAL,
            flags: NO_REPLY_EXPECTED,
            fields: vec![
                (PATH, "o", FieldValue::Text(path)),
                (INTERFACE, "s", FieldValue::Text(interface)),
                (MEMBER, "s", FieldValue::Text(member)),
                (SENDER, "s", FieldValue::Text(sender)),
            ],
            body: Vec::new(),
            fds: Vec::new(),
        }
    }

    pub fn method_call(
        destination: &'a str,
        path: &'a str,
        interface: &'a str,
        member: &'a str,
    ) -> Self {
        Self {
            kind: METHOD_CALL,
            flags: 0,
            fields: vec![
                (PATH, "o", FieldValue::Text(path)),
                (INTERFACE, "s", FieldValue::Text(interface)),
                (MEMBER, "s", FieldValue::Text(member)),
                (DESTINATION, "s", FieldValue::Text(destination)),
            ],
            body: Vec::new(),
            fds: Vec::new(),
        }
    }

    /// Sets the arguments, `value` written as the struct of `signature`.
    pub fn with_body(mut self, signature: &'a str, value: &impl serde::Serialize) -> Self {
        self.set_body(signature, value);
        self
    }

    fn set_body(&mut self, signature: &'a str, value: &impl serde::Serialize) {
        let whole = Signature::try_from(format!("({signature})").as_str())
            .expect("the sandbox's own signatures are valid");
        let context = Context::new(Endian::Little, 0);
        let data = zbus::wire::to_bytes_for_signature(context, &whole, value)
            .expect("the sandbox's own messages serialize");
        self.body = data.bytes().to_vec();
        self.fds = data
            .fds()
            .iter()
            .map(|fd| fd.as_fd().try_clone_to_owned())
            .collect::<Result<_, _>>()
            .expect("the sandbox can copy the descriptors it sends");
        self.fields
            .push((SIGNATURE, "g", FieldValue::Text(signature)));
        if !self.fds.is_empty() {
            self.fields
                .push((UNIX_FDS, "u", FieldValue::Number(self.fds.len() as u32)));
        }
    }

    pub fn bytes(&self, serial: u32) -> Vec<u8> {
        let mut message = vec![b'l', self.kind, self.flags, PROTOCOL_VERSION];
        message.extend((self.body.len() as u32).to_le_bytes());
        message.extend(serial.to_le_bytes());
        message.extend([0; 4]);
        for (code, signature, value) in &self.fields {
            message.resize(padded(message.len(), 8), 0);
            message.push(*code);
            message.push(signature.len() as u8);
            message.extend(signature.as_bytes());
            message.push(0);
            match value {
                FieldValue::Text(text) if *signature == "g" => {
                    message.push(text.len() as u8);
                    message.extend(text.as_bytes());
                }
                FieldValue::Text(text) => {
                    message.resize(padded(message.len(), 4), 0);
                    message.extend((text.len() as u32).to_le_bytes());
                    message.extend(text.as_bytes());
                }
                FieldValue::Number(number) => {
                    message.resize(padded(message.len(), 4), 0);
                    message.extend(number.to_le_bytes());
                }
            }
            if matches!(value, FieldValue::Text(_)) {
                message.push(0);
            }
        }
        let fields = (message.len() - FIXED_HEADER) as u32;
        message[12..16].copy_from_slice(&fields.to_le_bytes());
        message.resize(padded(message.len(), 8), 0);
        message.extend(&self.body);
        message
    }

    /// The descriptors the arguments carry, sent along with the message.
    pub fn fds(&self) -> &[OwnedFd] {
        &self.fds
    }
}
