mod stamp;

use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

use luft_i18n::t;
use luft_software::http::{self, missing, offline};

use super::DOWNLOADS;
use crate::catalog::cache;
use crate::l10n::L10N;
use luft_store_seal::{Expiry, Keys, STORE_KEYS, Seal, Stamp};

const SEAL: &str = ".sig";
/// What schelf.store answers for something only invited people get when the
/// session it was asked with is fine but no longer let in.
pub fn no_access() -> String {
    t!(L10N, "core-store-no-access")
}

/// What it answers when there's no session it takes, such as one that ended.
pub fn session_ended() -> String {
    t!(L10N, "core-store-signed-out")
}

/// What a refused request to schelf.store means.
pub fn refused(error: ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(401) => session_ended(),
        ureq::Error::StatusCode(403) => no_access(),
        error => http::failure(error),
    }
}
const LENGTH: usize = size_of::<u64>();

/// How long keys schelf.store just sent count as its current ones, so
/// checking many listings asks for them once.
const KEYS_CURRENT: Duration = Duration::from_secs(60);

struct HeldKeys {
    keys: Arc<Keys>,
    asked: Option<Instant>,
}

static KEYS: Mutex<Option<HeldKeys>> = Mutex::new(None);

/// How long a copy on disk is used without asking schelf.store whether it changed.
#[derive(Clone, Copy)]
pub enum Age {
    Within(Duration),
    Current,
}

/// A document as schelf.store answered: its bytes, its seal and the tag to
/// ask with whether it changed.
struct Stored {
    body: Vec<u8>,
    seal: Vec<u8>,
    tag: Option<String>,
}

impl Stored {
    /// The copy as one file, so a document and its seal never part: the
    /// bytes, the seal, the tag, then the lengths of the last two.
    fn pack(&self) -> Vec<u8> {
        let tag = self.tag.as_deref().unwrap_or_default().as_bytes();
        [
            &self.body,
            &self.seal,
            tag,
            &(self.seal.len() as u64).to_le_bytes(),
            &(tag.len() as u64).to_le_bytes(),
        ]
        .concat()
    }

    fn unpack(mut bytes: Vec<u8>) -> Option<Self> {
        let mut length = || {
            let at = bytes.len().checked_sub(LENGTH)?;
            let length = u64::from_le_bytes(bytes[at..].try_into().ok()?);
            bytes.truncate(at);
            usize::try_from(length).ok()
        };
        let tag_length = length()?;
        let seal_length = length()?;
        let tag = bytes.split_off(bytes.len().checked_sub(tag_length)?);
        let seal = bytes.split_off(bytes.len().checked_sub(seal_length)?);
        Some(Self {
            body: bytes,
            seal,
            tag: String::from_utf8(tag).ok().filter(|tag| !tag.is_empty()),
        })
    }
}

struct Cached {
    path: PathBuf,
}

impl Cached {
    fn of(document: &str) -> Self {
        Self {
            path: cache::folder().join("store").join(document),
        }
    }

    fn younger_than(&self, age: Duration) -> bool {
        self.path
            .metadata()
            .and_then(|metadata| metadata.modified())
            .ok()
            .and_then(|modified| SystemTime::now().duration_since(modified).ok())
            .is_some_and(|elapsed| elapsed < age)
    }

    fn read(&self) -> Option<Stored> {
        Stored::unpack(fs::read(&self.path).ok()?)
    }

    fn touch(&self) {
        let _ = fs::File::options()
            .append(true)
            .open(&self.path)
            .and_then(|file| file.set_modified(SystemTime::now()));
    }

    fn store(&self, stored: &Stored) {
        let _ = crate::disk::replace(&self.path, &stored.pack());
    }
}

enum Answer {
    Changed { body: Vec<u8>, tag: Option<String> },
    Same,
}

fn get(url: &str, tag: Option<&str>, session: Option<&str>) -> Result<Answer, String> {
    let mut request = http::agent(url).get(url);
    if let Some(tag) = tag {
        request = request.header("if-none-match", tag);
    }
    if let Some(session) = session {
        request = request.header("authorization", format!("Bearer {session}"));
    }
    match request.call() {
        Ok(response) if response.status() == 304 => Ok(Answer::Same),
        Ok(response) => {
            let tag = response
                .headers()
                .get("etag")
                .and_then(|value| value.to_str().ok())
                .map(str::to_owned);
            let body = response
                .into_body()
                .with_config()
                .limit(64 * 1024 * 1024)
                .read_to_vec()
                .map_err(|_| offline())?;
            Ok(Answer::Changed { body, tag })
        }
        Err(error) => Err(refused(error)),
    }
}

fn bytes(url: &str, session: Option<&str>) -> Result<Vec<u8>, String> {
    match get(url, None, session)? {
        Answer::Changed { body, .. } => Ok(body),
        Answer::Same => Err(offline()),
    }
}

/// The document's bytes with what `check` makes of them and their seal. A
/// copy on disk is used when it's recent enough, otherwise schelf.store is
/// asked again, and the copy on disk stands in when it can't be reached.
/// Only what passes `check` is used or kept, so a damaged copy on disk is
/// fetched anew rather than asked about by its tag. A copy that has expired
/// is never used, one signed for another path is never used, and one older
/// than the last taken from schelf.store is never taken. `expiry` says whether the document has to expire at all.
/// A document only invited people get is asked for with their `session`,
/// and one schelf.store no longer lets them have is never used.
fn load<T>(
    document: &str,
    age: Age,
    expiry: Expiry,
    session: Option<&str>,
    check: impl Fn(&[u8], &Seal) -> Result<T, String>,
) -> Result<(Vec<u8>, T), String> {
    let cached = Cached::of(document);
    let trusted = |stored: &Stored| {
        let checked = check(&stored.body, &Seal::read(&stored.seal)?)?;
        Ok::<_, String>((checked, Stamp::read(&stored.body, document, expiry)?))
    };
    let on_disk = cached
        .read()
        .and_then(|copy| Some((trusted(&copy).ok()?, copy)));
    let recent = matches!(age, Age::Within(age) if cached.younger_than(age));
    let (held, tag) = match on_disk {
        Some(((checked, stamp), copy)) if recent && stamp.current().is_ok() => {
            return Ok((copy.body, checked));
        }
        Some(((checked, stamp), copy)) => (Some((copy.body, checked, stamp)), copy.tag),
        None => (None, None),
    };
    let held = |unreachable: String| {
        let (body, checked, stamp) = held.ok_or(unreachable)?;
        stamp.current()?;
        Ok((body, checked))
    };
    let url = format!("{DOWNLOADS}{document}");
    let fetched = get(&url, tag.as_deref(), session).and_then(|answer| match answer {
        Answer::Same => Ok(None),
        Answer::Changed { body, tag } => {
            let seal = bytes(&format!("{url}{SEAL}"), session)?;
            let fresh = Stored { body, seal, tag };
            let (checked, stamp) = trusted(&fresh)?;
            stamp::accept(&stamp, document)?;
            cached.store(&fresh);
            Ok(Some((fresh.body, checked)))
        }
    });
    match fetched {
        Ok(Some(fresh)) => Ok(fresh),
        Ok(None) => {
            cached.touch();
            held(offline())
        }
        Err(error) if error == missing() || error == no_access() || error == session_ended() => {
            Err(error)
        }
        Err(error) => held(error),
    }
}

fn keys(age: Age) -> Result<Arc<Keys>, String> {
    let mut slot = KEYS.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(held) = slot.as_ref()
        && (matches!(age, Age::Within(_))
            || held
                .asked
                .is_some_and(|asked| asked.elapsed() < KEYS_CURRENT))
    {
        return Ok(held.keys.clone());
    }
    let (_, keys) = load(STORE_KEYS, age, Expiry::WhenGiven, None, Keys::read)?;
    let keys = Arc::new(keys);
    *slot = Some(HeldKeys {
        keys: keys.clone(),
        asked: matches!(age, Age::Current).then(Instant::now),
    });
    Ok(keys)
}

/// The keys as schelf.store has them now, for when `refused` ones don't
/// match a seal.
fn newer_keys(refused: &Arc<Keys>) -> Result<Arc<Keys>, String> {
    KEYS.lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .take_if(|held| Arc::ptr_eq(&held.keys, refused));
    keys(Age::Current)
}

fn verified(document: &str, age: Age, session: Option<&str>) -> Result<Vec<u8>, String> {
    let (body, ()) = load(document, age, Expiry::Required, session, |body, seal| {
        let keys = keys(age)?;
        keys.verify(body, seal)
            .or_else(|_| newer_keys(&keys)?.verify(body, seal))
    })?;
    Ok(body)
}

/// A document from schelf.store, checked against the store's keys before
/// anything reads it or it's kept on disk.
pub fn fetch(document: &str, age: Age) -> Result<Vec<u8>, String> {
    verified(document, age, None)
}

/// A document schelf.store only gives the people it invited, asked for with
/// their `session` and checked like any other.
pub fn fetch_invited(document: &str, age: Age, session: &str) -> Result<Vec<u8>, String> {
    verified(document, age, Some(session))
}

/// A document and its seal as Schelf last took them from schelf.store, for a
/// service that checks the store's signature itself.
pub struct Sealed {
    pub body: Vec<u8>,
    pub seal: Vec<u8>,
}

pub fn sealed(document: &str) -> Result<Sealed, String> {
    let stored = Cached::of(document)
        .read()
        .ok_or_else(|| t!(L10N, "core-store-no-copy", document = document))?;
    Ok(Sealed {
        body: stored.body,
        seal: stored.seal,
    })
}

#[cfg(test)]
mod tests {
    use super::Stored;

    #[test]
    fn a_stored_document_reads_back_whole_or_not_at_all() {
        let stored = Stored {
            body: b"{\"apps\":[]}".to_vec(),
            seal: b"{\"key\":\"k\",\"sig\":\"s\"}".to_vec(),
            tag: Some("\"abc\"".into()),
        };
        let packed = stored.pack();
        let read = Stored::unpack(packed.clone()).unwrap();
        assert_eq!(read.body, stored.body);
        assert_eq!(read.seal, stored.seal);
        assert_eq!(read.tag, stored.tag);
        assert!(Stored::unpack(packed[packed.len() - 12..].to_vec()).is_none());
        assert!(Stored::unpack(stored.body).is_none());
    }
}
