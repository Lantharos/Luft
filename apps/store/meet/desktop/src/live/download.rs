use std::io::{self, Read};
use std::time::Duration;

use luft_i18n::t;
use luft_tls::Peer;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use specta::Type;
use ureq::Agent;

use super::{newest, signature};
use crate::L10N;

const DOWNLOADS: &str = "https://get.luft.computer";
const MAJOR: &str = "1";
const POINTER: &str = "latest.json";
const ATTEMPTS: u32 = 6;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
const READ_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Type)]
#[serde(rename_all = "lowercase")]
pub enum Channel {
    Latest,
    Nightly,
}

impl Channel {
    fn folder(self) -> &'static str {
        match self {
            Self::Latest => MAJOR,
            Self::Nightly => "nightly",
        }
    }
}

#[derive(Deserialize)]
struct Pointer {
    path: String,
    name: String,
    version: String,
    size: u64,
    sha256: String,
}

pub struct Located {
    pub iso: String,
    pub size: u64,
    pub checksum: [u8; 32],
}

pub struct Trust<'a> {
    pub iso_key: &'a str,
    pub pointer_key: &'a str,
    pub newest_seen: &'a newest::Seen,
}

struct Published {
    located: Located,
    folder: &'static str,
    version: String,
}

fn missing(error: &ureq::Error) -> bool {
    matches!(error, ureq::Error::StatusCode(404))
}

fn invalid(message: String) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message)
}

fn signed_pointer(
    agent: &Agent,
    downloads: &str,
    key: &str,
    folder: &str,
) -> Result<Pointer, Fetch> {
    let place = format!("{folder}/{POINTER}");
    let url = format!("{downloads}/{place}");
    let pointer = text(agent, &url)?;
    let halves = halves(agent, &url, || t!(L10N, "live-pointer-not-signed"))?;
    signature::verify_pointer(key, &pointer, &halves).map_err(unreadable)?;
    let pointer: Pointer = serde_json::from_str(&pointer)
        .map_err(|_| unreadable(t!(L10N, "live-pointer-unreadable")))?;
    if pointer.path != place {
        return Err(unreadable(t!(L10N, "live-pointer-not-signed")));
    }
    Ok(pointer)
}

fn locate_at(
    agent: &Agent,
    downloads: &str,
    trust: &Trust,
    channel: Channel,
) -> io::Result<Published> {
    let folder = channel.folder();
    let pointer = match signed_pointer(agent, downloads, trust.pointer_key, folder) {
        Err(Fetch::Missing) if channel == Channel::Latest => {
            return locate_at(agent, downloads, trust, Channel::Nightly);
        }
        fetched => fetched.map_err(Fetch::into_io)?,
    };
    if let Some(seen) = trust.newest_seen.get(folder)
        && newest::older(&pointer.version, seen)
    {
        return Err(invalid(t!(
            L10N,
            "live-pointer-older",
            offered = pointer.version,
            seen = seen.clone()
        )));
    }
    let iso = format!("{downloads}/{folder}/{}", pointer.name);
    let checksum = checksum(agent, trust.iso_key, &iso).map_err(Fetch::into_io)?;
    if parse_checksum(&pointer.sha256) != Some(checksum) {
        return Err(invalid(format!(
            "{} has two different checksums",
            pointer.name
        )));
    }
    Ok(Published {
        located: Located {
            iso,
            size: pointer.size,
            checksum,
        },
        folder,
        version: pointer.version,
    })
}

pub fn locate(agent: &Agent, channel: Channel) -> io::Result<Located> {
    let seen = newest::seen();
    let published = locate_at(
        agent,
        DOWNLOADS,
        &Trust {
            iso_key: signature::ISO_KEY,
            pointer_key: signature::POINTER_KEY,
            newest_seen: &seen,
        },
        channel,
    )?;
    newest::remember(seen, published.folder, published.version)?;
    Ok(published.located)
}

pub fn agent() -> Agent {
    Agent::config_builder()
        .tls_config(luft_tls::ureq(Peer::Luft))
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .timeout_per_read(Some(READ_TIMEOUT))
        .http_status_as_error(true)
        .build()
        .into()
}

fn failed(error: ureq::Error) -> io::Error {
    io::Error::other(error.to_string())
}

pub fn file_name(url: &str) -> &str {
    url.rsplit('/').next().unwrap_or(url)
}

pub fn parse_checksum(text: &str) -> Option<[u8; 32]> {
    let hex = text.split_whitespace().next()?;
    if hex.len() != 64 {
        return None;
    }
    let mut digest = [0; 32];
    for (index, byte) in digest.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&hex[index * 2..index * 2 + 2], 16).ok()?;
    }
    Some(digest)
}

pub fn format_checksum(digest: &[u8; 32]) -> String {
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

enum Fetch {
    Missing,
    Failed(io::Error),
}

impl Fetch {
    fn into_io(self) -> io::Error {
        match self {
            Self::Missing => {
                io::Error::new(io::ErrorKind::NotFound, t!(L10N, "live-not-published"))
            }
            Self::Failed(error) => error,
        }
    }
}

fn fetched(error: ureq::Error) -> Fetch {
    if missing(&error) {
        Fetch::Missing
    } else {
        Fetch::Failed(failed(error))
    }
}

fn text(agent: &Agent, url: &str) -> Result<String, Fetch> {
    agent
        .get(url)
        .call()
        .map_err(fetched)?
        .body_mut()
        .read_to_string()
        .map_err(fetched)
}

/// The two halves of the signature of the file at `url`.
fn halves(agent: &Agent, url: &str, unsigned: impl Fn() -> String) -> Result<[Vec<u8>; 2], Fetch> {
    let half = |suffix| {
        let fetched_half = agent
            .get(format!("{url}.{suffix}"))
            .call()
            .map_err(fetched)
            .and_then(|mut response| response.body_mut().read_to_vec().map_err(fetched));
        match fetched_half {
            Err(Fetch::Missing) => Err(unreadable(unsigned())),
            other => other,
        }
    };
    let [ed25519, ml_dsa] = signature::HALVES;
    Ok([half(ed25519)?, half(ml_dsa)?])
}

fn unreadable(message: String) -> Fetch {
    Fetch::Failed(io::Error::new(io::ErrorKind::InvalidData, message))
}

fn checksum(agent: &Agent, key: &str, iso: &str) -> Result<[u8; 32], Fetch> {
    let url = format!("{iso}.sha256");
    let checksum = text(agent, &url)?;
    let halves = halves(agent, &url, || {
        t!(L10N, "live-not-signed", iso = file_name(iso))
    })?;
    signature::verify(key, &checksum, &halves, file_name(iso)).map_err(unreadable)?;
    parse_checksum(&checksum).ok_or_else(|| unreadable(t!(L10N, "live-checksum-unreadable")))
}

pub struct Download {
    agent: Agent,
    url: String,
    position: u64,
    pub total: u64,
    body: Box<dyn Read + Send>,
}

impl Download {
    pub fn open(agent: &Agent, url: &str) -> io::Result<Self> {
        Self::open_from(agent, url, 0)
    }

    /// Carries on at `from` where the server can, and starts over where it can't.
    pub fn open_from(agent: &Agent, url: &str, from: u64) -> io::Result<Self> {
        let response = match from {
            0 => agent.get(url).call(),
            _ => match ranged(agent, url, from) {
                Err(ureq::Error::StatusCode(416)) => agent.get(url).call(),
                answered => answered,
            },
        }
        .map_err(failed)?;
        let position = if response.status() == 206 { from } else { 0 };
        let total = response
            .headers()
            .get("content-length")
            .and_then(|value| value.to_str().ok()?.parse::<u64>().ok())
            .map_or(0, |length| position + length);
        Ok(Self {
            agent: agent.clone(),
            url: url.to_owned(),
            position,
            total,
            body: Box::new(response.into_body().into_reader()),
        })
    }

    pub fn position(&self) -> u64 {
        self.position
    }

    fn resume(&mut self) -> io::Result<()> {
        let response = ranged(&self.agent, &self.url, self.position).map_err(failed)?;
        if response.status() != 206 {
            return Err(io::Error::other(t!(L10N, "live-download-not-resumable")));
        }
        self.body = Box::new(response.into_body().into_reader());
        Ok(())
    }
}

fn ranged(
    agent: &Agent,
    url: &str,
    from: u64,
) -> Result<ureq::http::Response<ureq::Body>, ureq::Error> {
    agent
        .get(url)
        .header("Range", format!("bytes={from}-"))
        .call()
}

impl Read for Download {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let mut attempt = 0;
        loop {
            match self.body.read(buffer) {
                Ok(0) if self.total != 0 && self.position < self.total => {}
                Ok(read) => {
                    self.position += read as u64;
                    return Ok(read);
                }
                Err(error) if attempt + 1 >= ATTEMPTS => return Err(error),
                Err(_) => {}
            }
            attempt += 1;
            std::thread::sleep(Duration::from_secs(2u64.pow(attempt)));
            if let Err(error) = self.resume()
                && attempt + 1 >= ATTEMPTS
            {
                return Err(error);
            }
        }
    }
}

pub struct Hashing<R, F> {
    inner: R,
    hasher: Sha256,
    read: u64,
    progress: F,
}

impl<R: Read, F: FnMut(u64) -> io::Result<()>> Hashing<R, F> {
    pub fn new(inner: R, progress: F) -> Self {
        Self {
            inner,
            hasher: Sha256::new(),
            read: 0,
            progress,
        }
    }

    pub fn then<N: Read>(self, inner: N) -> Hashing<N, F> {
        Hashing {
            inner,
            hasher: self.hasher,
            read: self.read,
            progress: self.progress,
        }
    }

    pub fn digest(self) -> [u8; 32] {
        self.hasher.finalize().into()
    }
}

impl<R: Read, F: FnMut(u64) -> io::Result<()>> Read for Hashing<R, F> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let read = self.inner.read(buffer)?;
        self.hasher.update(&buffer[..read]);
        self.read += read as u64;
        (self.progress)(self.read)?;
        Ok(read)
    }
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Write};
    use std::net::{SocketAddr, TcpListener, TcpStream};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, LazyLock};
    use std::thread::JoinHandle;

    use super::signature::signed::{CHECKSUM, Signer};
    use super::*;

    type Files = Vec<(String, Vec<u8>)>;

    struct Keys {
        iso: Signer,
        pointer: Signer,
    }

    static KEYS: LazyLock<Keys> = LazyLock::new(Keys::new);
    static FORGER: LazyLock<Keys> = LazyLock::new(Keys::new);

    impl Keys {
        fn new() -> Self {
            Self {
                iso: Signer::new(),
                pointer: Signer::new(),
            }
        }

        fn signed(signer: &Signer, file: &str, body: &str) -> Files {
            let [ed25519, ml_dsa] = signer.halves(body);
            let [ed25519_name, ml_dsa_name] = signature::HALVES;
            vec![
                (file.to_owned(), body.as_bytes().to_vec()),
                (format!("{file}.{ed25519_name}"), ed25519),
                (format!("{file}.{ml_dsa_name}"), ml_dsa),
            ]
        }

        fn pointer(&self, folder: &str, signed_for: &str) -> Files {
            let pointer = format!(
                r#"{{"path": "{signed_for}/latest.json", "name": "luft-nightly.iso", "version": "1.1-nightly.21", "size": 4096, "sha256": "{}"}}"#,
                "ab".repeat(32)
            );
            Self::signed(&self.pointer, &format!("{folder}/latest.json"), &pointer)
        }

        fn checksum(&self, folder: &str) -> Files {
            Self::signed(
                &self.iso,
                &format!("{folder}/luft-nightly.iso.sha256"),
                CHECKSUM,
            )
        }

        fn located(
            &self,
            downloads: &str,
            seen: &newest::Seen,
            channel: Channel,
        ) -> io::Result<Located> {
            let (iso_key, pointer_key) = (self.iso.key(), self.pointer.key());
            let trust = Trust {
                iso_key: &iso_key,
                pointer_key: &pointer_key,
                newest_seen: seen,
            };
            locate_at(&plain_agent(), downloads, &trust, channel).map(|published| published.located)
        }
    }

    struct Published {
        url: String,
        address: SocketAddr,
        stop: Arc<AtomicBool>,
        thread: Option<JoinHandle<()>>,
    }

    impl Published {
        fn url(&self) -> &str {
            &self.url
        }
    }

    impl Drop for Published {
        fn drop(&mut self) {
            self.stop.store(true, Ordering::Relaxed);
            let _ = TcpStream::connect(self.address);
            if let Some(thread) = self.thread.take() {
                let _ = thread.join();
            }
        }
    }

    fn published(files: Files) -> Published {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let stopping = stop.clone();
        let thread = std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                if stopping.load(Ordering::Relaxed) {
                    break;
                }
                let mut reader = BufReader::new(&stream);
                let mut request = String::new();
                if reader.read_line(&mut request).unwrap_or(0) == 0 {
                    continue;
                }
                let path = request
                    .split_whitespace()
                    .nth(1)
                    .unwrap_or_default()
                    .to_owned();
                while reader.read_line(&mut String::new()).unwrap_or(0) > 2 {}
                let reply = match files.iter().find(|(name, _)| path == format!("/{name}")) {
                    Some((_, body)) => [
                        format!(
                            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            body.len()
                        )
                        .into_bytes(),
                        body.clone(),
                    ]
                    .concat(),
                    None => {
                        b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                            .to_vec()
                    }
                };
                let _ = (&stream).write_all(&reply);
            }
        });
        Published {
            url: format!("http://{address}"),
            address,
            stop,
            thread: Some(thread),
        }
    }

    fn plain_agent() -> Agent {
        Agent::config_builder()
            .http_status_as_error(true)
            .build()
            .into()
    }

    #[test]
    fn the_newest_iso_is_found_through_its_folders_pointer() {
        let downloads =
            published([KEYS.pointer("nightly", "nightly"), KEYS.checksum("nightly")].concat());
        let located = KEYS
            .located(downloads.url(), &newest::Seen::new(), Channel::Nightly)
            .unwrap();
        assert_eq!(
            located.iso,
            format!("{}/nightly/luft-nightly.iso", downloads.url())
        );
        assert_eq!(located.size, 4096);
        assert_eq!(located.checksum, [0xab; 32]);
    }

    #[test]
    fn a_pointer_counts_only_when_signed_for_its_folder() {
        let mut unsigned = KEYS.pointer("nightly", "nightly");
        unsigned.truncate(1);
        let unsigned = published([unsigned, KEYS.checksum("nightly")].concat());
        assert!(
            KEYS.located(unsigned.url(), &newest::Seen::new(), Channel::Nightly)
                .is_err()
        );
        let from_releases =
            published([KEYS.pointer("nightly", "1"), KEYS.checksum("nightly")].concat());
        assert!(
            KEYS.located(from_releases.url(), &newest::Seen::new(), Channel::Nightly)
                .is_err()
        );
    }

    #[test]
    fn a_pointer_or_checksum_signed_by_another_key_is_refused() {
        let forged_pointer = published(
            [
                FORGER.pointer("nightly", "nightly"),
                KEYS.checksum("nightly"),
            ]
            .concat(),
        );
        assert!(
            KEYS.located(forged_pointer.url(), &newest::Seen::new(), Channel::Nightly)
                .is_err()
        );
        let forged_checksum = published(
            [
                KEYS.pointer("nightly", "nightly"),
                FORGER.checksum("nightly"),
            ]
            .concat(),
        );
        assert!(
            KEYS.located(
                forged_checksum.url(),
                &newest::Seen::new(),
                Channel::Nightly
            )
            .is_err()
        );
    }

    #[test]
    fn an_older_build_than_one_seen_before_is_refused() {
        let downloads =
            published([KEYS.pointer("nightly", "nightly"), KEYS.checksum("nightly")].concat());
        let seen = |version: &str| newest::Seen::from([("nightly".to_owned(), version.to_owned())]);
        assert!(
            KEYS.located(downloads.url(), &seen("1.1-nightly.22"), Channel::Nightly)
                .is_err()
        );
        assert!(
            KEYS.located(downloads.url(), &seen("1.1-nightly.21"), Channel::Nightly)
                .is_ok()
        );
    }

    #[test]
    fn an_unsigned_checksum_is_refused() {
        let mut checksum = KEYS.checksum("nightly");
        checksum.truncate(2);
        let downloads = published([KEYS.pointer("nightly", "nightly"), checksum].concat());
        assert!(
            KEYS.located(downloads.url(), &newest::Seen::new(), Channel::Nightly)
                .is_err()
        );
    }

    #[test]
    fn releases_are_found_in_the_major_versions_folder() {
        let downloads = published([KEYS.pointer("1", "1"), KEYS.checksum("1")].concat());
        let located = KEYS
            .located(downloads.url(), &newest::Seen::new(), Channel::Latest)
            .unwrap();
        assert_eq!(
            located.iso,
            format!("{}/1/luft-nightly.iso", downloads.url())
        );
    }

    #[test]
    fn the_checksum_file_names_the_digest_first() {
        let line = format!("{}  luft-1.1-nightly.21.iso\n", "ab".repeat(32));
        assert_eq!(parse_checksum(&line), Some([0xab; 32]));
        assert_eq!(parse_checksum("not a checksum"), None);
        assert_eq!(
            parse_checksum(&format_checksum(&[0xab; 32])),
            Some([0xab; 32])
        );
    }
}
