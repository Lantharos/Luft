use std::fs::File;
use std::io::{self, Read};
use std::path::PathBuf;

const LETTERS: &[u8] = b"abcdefghijkmnpqrstuvwxyz";
const ALPHABET: &[u8] = b"abcdefghijkmnpqrstuvwxyz23456789";
const HANDLE_LENGTH: usize = 10;

pub fn runtime() -> io::Result<PathBuf> {
    std::env::var_os("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .ok_or_else(|| {
            io::Error::other(
                "XDG_RUNTIME_DIR isn't set, so there is no private place for the display",
            )
        })
}

pub fn root() -> io::Result<PathBuf> {
    Ok(runtime()?.join("tandem"))
}

pub fn display(handle: &str) -> io::Result<PathBuf> {
    if !crate::target::is_handle(handle) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(root()?.join(handle))
}

pub fn bus(handle: &str) -> io::Result<PathBuf> {
    Ok(display(handle)?.join("bus"))
}

pub fn cache_home() -> io::Result<PathBuf> {
    std::env::var_os("XDG_CACHE_HOME")
        .filter(|path| !path.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".cache")))
        .ok_or_else(|| io::Error::other("neither XDG_CACHE_HOME nor HOME is set"))
}

pub fn wayland_socket(handle: &str) -> String {
    format!("tandem-{handle}")
}

pub fn is_running(handle: &str) -> bool {
    bus(handle).is_ok_and(|bus| bus.exists())
}

pub fn new_handle() -> io::Result<String> {
    let mut bytes = [0; HANDLE_LENGTH];
    File::open("/dev/urandom")?.read_exact(&mut bytes)?;
    Ok(bytes
        .iter()
        .enumerate()
        .map(|(index, byte)| {
            let characters = if index == 0 { LETTERS } else { ALPHABET };
            char::from(characters[usize::from(*byte) % characters.len()])
        })
        .collect())
}
