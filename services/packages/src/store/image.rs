use std::fmt::Write as _;
use std::fs::{self, File};
use std::io::Write as _;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::process::{Command, Stdio};

use anyhow::{Context, Result};
use luft_command::failure;

use super::objects;
use crate::build::stage::{Content, Entry, Kind, Tree};

const NOTHING: &str = "-";

/// Text as a field of a description, where spaces, `=` and backslashes mean something and a
/// lone dash is nothing.
fn field(bytes: &[u8]) -> String {
    if bytes == NOTHING.as_bytes() {
        return "\\x2d".to_owned();
    }
    let mut field = String::with_capacity(bytes.len());
    for byte in bytes {
        if byte.is_ascii_graphic() && !matches!(byte, b'\\' | b'=') {
            field.push(char::from(*byte));
        } else {
            let _ = write!(field, "\\x{byte:02x}");
        }
    }
    field
}

fn small(content: &Content) -> Result<Vec<u8>> {
    match content {
        Content::Text(text) => Ok(text.clone().into_bytes()),
        Content::Layer(source) => {
            fs::read(&source.file).with_context(|| format!("Reading {}", source.file.display()))
        }
    }
}

/// One path as mkcomposefs reads it. It counts links itself.
fn line(path: &Path, entry: &Entry, label: &str, digest: Option<&str>) -> Result<String> {
    let (size, payload, content) = match (&entry.kind, digest) {
        (Kind::Folder, _) => (0, None, None),
        (Kind::Link(target), _) => {
            let target = target.as_os_str().as_bytes();
            (target.len() as u64, Some(field(target)), None)
        }
        (Kind::File(content), Some(digest)) => (content.size(), Some(objects::name(digest)), None),
        (Kind::File(content), None) => {
            let bytes = small(content)?;
            let held = (!bytes.is_empty()).then(|| field(&bytes));
            (bytes.len() as u64, None, held)
        }
    };
    let mut line = format!(
        "{} {size} {:o} 1 {} {} 0 {}.{} {} {} {NOTHING} security.selinux={}\\x00",
        field(path.as_os_str().as_bytes()),
        entry.mode,
        entry.uid,
        entry.gid,
        entry.modified.0,
        entry.modified.1,
        payload.as_deref().unwrap_or(NOTHING),
        content.as_deref().unwrap_or(NOTHING),
        field(label.as_bytes()),
    );
    for (name, value) in &entry.attributes {
        let _ = write!(line, " {}={}", field(name.to_bytes()), field(value));
    }
    line.push('\n');
    Ok(line)
}

/// What the image of `tree` holds: every path with its `labels` and the `digests` of the
/// objects with its content, both in the tree's order.
pub fn describe(tree: &Tree, labels: &[String], digests: &[Option<String>]) -> Result<String> {
    tree.entries()
        .zip(labels)
        .zip(digests)
        .map(|(((path, entry), label), digest)| line(path, entry, label, digest.as_deref()))
        .collect()
}

/// Makes the image of a description at `at` and has it reach the drive.
pub fn make(description: &str, at: &Path) -> Result<()> {
    let mut command = Command::new("mkcomposefs")
        .args(["--from-file", "-"])
        .arg(at)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .context("Starting mkcomposefs")?;
    let sent = command
        .stdin
        .take()
        .context("Reaching mkcomposefs")?
        .write_all(description.as_bytes());
    let output = command.wait_with_output()?;
    if !output.status.success() {
        return Err(failure("mkcomposefs", &output.stderr)).context("Making the extension image");
    }
    sent.context("Describing the extension image")?;
    File::open(at)?
        .sync_all()
        .context("Writing the extension image to the drive")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::build::stage::tree::Time;

    #[test]
    fn describes_odd_names_and_contents() {
        let entry = |kind, mode| Entry {
            kind,
            mode,
            uid: 0,
            gid: 7,
            modified: Time(1, 5),
            attributes: vec![(c"user.a b".to_owned(), b"=\0".to_vec())],
        };
        let text = |text: &str| entry(Kind::File(Content::Text(text.to_owned())), 0o100644);
        let described = |path: &str, entry: &Entry, digest: Option<&str>| {
            line(Path::new(path), entry, "l:s0", digest).unwrap()
        };
        let label = "security.selinux=l:s0\\x00 user.a\\x20b=\\x3d\\x00\n";
        for (path, entry, digest, fields) in [
            (
                "/usr/a b\\c=\u{e9}",
                text("x"),
                Some("abcdef"),
                "/usr/a\\x20b\\x5cc\\x3d\\xc3\\xa9 1 100644 1 0 7 0 1.5 ab/cdef - -",
            ),
            (
                "/usr/a",
                text("-"),
                None,
                "/usr/a 1 100644 1 0 7 0 1.5 - \\x2d -",
            ),
            (
                "/usr/a",
                text(""),
                None,
                "/usr/a 0 100644 1 0 7 0 1.5 - - -",
            ),
            (
                "/usr/l",
                entry(Kind::Link("-".into()), 0o120777),
                None,
                "/usr/l 1 120777 1 0 7 0 1.5 \\x2d - -",
            ),
        ] {
            assert_eq!(described(path, &entry, digest), format!("{fields} {label}"));
        }
    }
}
