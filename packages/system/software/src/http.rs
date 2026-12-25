use std::fs::File;
use std::io::{BufWriter, Read, Write};
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;

use luft_tls::Agents;
use ureq::Agent;

use crate::task::{CANCELLED, Task};

const USER_AGENT: &str = "Luft Software (https://github.com/Lantharos)";
pub const OFFLINE: &str = "You're offline, or the server couldn't be reached.";
pub const MISSING: &str = "That isn't available any more.";
const STOPPED: &str = "The download stopped before it finished.";

pub fn failure(error: ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(404 | 410) => MISSING.into(),
        _ => OFFLINE.into(),
    }
}

pub fn agent(url: &str) -> &'static Agent {
    static AGENTS: OnceLock<Agents> = OnceLock::new();
    AGENTS
        .get_or_init(|| {
            Agents::new(|tls| {
                Agent::config_builder()
                    .user_agent(USER_AGENT)
                    .https_only(true)
                    .timeout_connect(Some(Duration::from_secs(15)))
                    .timeout_recv_response(Some(Duration::from_secs(30)))
                    .timeout_per_read(Some(Duration::from_secs(30)))
                    .tls_config(tls)
                    .build()
                    .into()
            })
        })
        .to(url)
}

pub fn text(url: &str) -> Result<String, String> {
    read(agent(url).get(url).call().map_err(failure)?)
}

pub fn bytes(url: &str) -> Result<Vec<u8>, String> {
    agent(url)
        .get(url)
        .call()
        .map_err(failure)?
        .into_body()
        .read_to_vec()
        .map_err(|_| OFFLINE.to_string())
}

pub fn read(response: ureq::http::Response<ureq::Body>) -> Result<String, String> {
    let mut body = String::new();
    response
        .into_body()
        .into_reader()
        .read_to_string(&mut body)
        .map_err(|_| OFFLINE.to_string())?;
    Ok(body)
}

/// Downloads `url` to `destination`, reporting how much arrived out of the
/// size the server gives, or `size` when it gives none.
pub fn download(
    url: &str,
    destination: &Path,
    size: Option<u64>,
    task: Task,
) -> Result<(), String> {
    save(
        agent(url).get(url).call().map_err(failure)?,
        destination,
        size,
        task,
    )
}

/// Writes the body of `response` to `destination`, as `download` does, leaving nothing there
/// when it doesn't all arrive.
pub fn save(
    response: ureq::http::Response<ureq::Body>,
    destination: &Path,
    size: Option<u64>,
    task: Task,
) -> Result<(), String> {
    write(response, destination, size, task).inspect_err(|_| {
        let _ = std::fs::remove_file(destination);
    })
}

fn write(
    response: ureq::http::Response<ureq::Body>,
    destination: &Path,
    size: Option<u64>,
    task: Task,
) -> Result<(), String> {
    let promised = response.body().content_length();
    let total = promised.or(size);
    let mut body = response
        .into_body()
        .into_with_config()
        .limit(u64::MAX)
        .reader();
    let mut file = BufWriter::new(File::create(destination).map_err(|error| error.to_string())?);
    let mut buffer = vec![0u8; 256 * 1024];
    let mut received = 0u64;
    loop {
        if task.cancel.is_cancelled() {
            return Err(CANCELLED.into());
        }
        let read = body.read(&mut buffer).map_err(|_| STOPPED.to_string())?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read])
            .map_err(|error| error.to_string())?;
        received += read as u64;
        task.downloaded(received, total);
    }
    if promised.is_some_and(|promised| received < promised) {
        return Err(STOPPED.into());
    }
    file.flush().map_err(|error| error.to_string())
}
