use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read};
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Child, ChildStderr, Command, Stdio};
use std::sync::{Arc, Mutex};

use anyhow::{Context, Result, anyhow, bail};
use luft_command::run;
use luft_variant::{Channel, Variant, Version, policy};
use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::progress::Pull;
use crate::{startup, storage};

const BOOTC: &str = "bootc";
const REGISTRY: &str = "registry";
const PROGRESS_FD: i32 = 3;
const CHECK_TIMEOUT: &str = "2m";
const SLOTS: [&str; 3] = ["booted", "staged", "rollback"];
const UNSIGNED: &str = "This update isn't signed with the key this computer trusts for its system, so it wasn't downloaded.";
const OLDER: &str =
    "This update is older than the version of Luft on this computer, so it wasn't installed.";
const VERSION: &str = "/config/Labels/org.opencontainers.image.version";
const NOT_PUBLISHED: [&str; 2] = ["manifest unknown", "name unknown"];
const FULL: &str = "No space left on device";
const CONFIGS: &str = "/run/updater";
const KEPT_TO_GO_BACK_TO: &str = "same fs-verity digest as the existing Some(Rollback) deployment";
const SIGNATURE_REFUSALS: [&str; 4] = [
    "A signature was required",
    "signature verification failed",
    "is not accepted",
    "rejected by policy",
];

fn unsigned(errors: &[u8]) -> bool {
    let errors = String::from_utf8_lossy(errors);
    SIGNATURE_REFUSALS
        .iter()
        .any(|refusal| errors.contains(refusal))
}

/// Bootc with mounts of its own, so that several can run at once.
fn command(arguments: &[&str]) -> Command {
    let mut command = Command::new("unshare");
    command.args(["--mount", BOOTC]).args(arguments);
    command
}

fn bootc(arguments: &[&str]) -> Result<Vec<u8>> {
    run(&mut command(arguments))
}

pub fn host() -> Result<Value> {
    Ok(serde_json::from_slice(&bootc(&[
        "status",
        "--format=json",
    ])?)?)
}

/// The composefs image a deployment runs, by its fs-verity digest.
pub fn verity<'a>(host: &'a Value, slot: &str) -> Option<&'a str> {
    host.pointer(&format!("/status/{slot}/composefs/verity"))
        .and_then(Value::as_str)
}

/// The IDs of the file objects a composefs image refers to.
pub fn image_objects(verity: &str) -> Result<Vec<u8>> {
    bootc(&["internals", "cfs", "image-objects", verity])
}

fn inspect(digest: &str) -> Option<Value> {
    let reference = format!("@{digest}");
    let config = bootc(&["internals", "cfs", "oci", "inspect", &reference, "--config"])
        .inspect_err(|error| eprintln!("Reading the image config of {digest}: {error:#}"))
        .ok()?;
    let config: Value = serde_json::from_slice(&config).ok()?;
    Some(json!({
        "created": config["created"],
        "config": { "Labels": config["config"]["Labels"] },
        "rootfs": { "diff_ids": config["rootfs"]["diff_ids"] },
    }))
}

/// The config of an image on the computer. A digest names one image for good, so each is read
/// once after a start.
fn image_config(digest: &str) -> Option<Value> {
    static KNOWN: Mutex<BTreeMap<String, Value>> = Mutex::new(BTreeMap::new());
    let mut known = KNOWN.lock().expect("image configs");
    if !known.contains_key(digest) {
        let kept = Path::new(CONFIGS).join(format!("{digest}.json"));
        let config = match fs::read(&kept) {
            Ok(config) => serde_json::from_slice(&config).ok()?,
            Err(_) => {
                let config = inspect(digest)?;
                if let Err(error) = keep(&kept, &config) {
                    eprintln!("Keeping {}: {error}", kept.display());
                }
                config
            }
        };
        known.insert(digest.to_owned(), config);
    }
    known.get(digest).cloned()
}

fn keep(path: &Path, config: &Value) -> std::io::Result<()> {
    let partial = path.with_extension("new");
    fs::write(&partial, config.to_string())?;
    fs::rename(&partial, path)
}

fn digests(host: &Value) -> impl Iterator<Item = &str> {
    SLOTS.iter().filter_map(move |slot| {
        host.pointer(&format!("/status/{slot}/image/imageDigest"))
            .and_then(Value::as_str)
    })
}

fn slot_config(host: &Value, slot: &str) -> Option<Value> {
    image_config(
        host.pointer(&format!("/status/{slot}/image/imageDigest"))?
            .as_str()?,
    )
}

fn version(config: &Value) -> Option<Version> {
    Version::parse(config.pointer(VERSION)?.as_str()?)
}

/// The running version's own name for it, such as 1.2-nightly.27.
pub fn running_version(host: &Value) -> Option<String> {
    version_name(host, "booted")
}

/// What the downloaded version that starts next is called.
pub fn staged_version() -> Result<String> {
    version_name(&host()?, "staged").context("The downloaded version has no name")
}

fn version_name(host: &Value, slot: &str) -> Option<String> {
    slot_config(host, slot)?
        .pointer(VERSION)?
        .as_str()
        .map(str::to_owned)
}

/// Whether an image is older than the running one, going by the version in its configuration,
/// which the image's signature covers. A running system without a version of Luft's, such as
/// a development build, has nothing to be older than.
fn older_than_running(host: &Value, config: Option<&Value>) -> bool {
    slot_config(host, "booted")
        .as_ref()
        .and_then(version)
        .is_some_and(|running| {
            config
                .and_then(version)
                .is_none_or(|offered| offered < running)
        })
}

/// Why this computer can't run an image, going by its configuration.
fn refusal(config: Option<&Value>) -> Result<Option<&'static str>> {
    Ok(if !storage::supported(config) {
        Some(storage::INCOMPATIBLE)
    } else if !startup::supported(config)? {
        Some(startup::NEW_KEY)
    } else {
        None
    })
}

fn check(config: Option<&Value>) -> Result<()> {
    match refusal(config)? {
        Some(refusal) => bail!(refusal),
        None => Ok(()),
    }
}

fn check_staged() -> Result<()> {
    let host = host()?;
    let Some(staged) = verity(&host, "staged") else {
        return Ok(());
    };
    let config = slot_config(&host, "staged");
    let problem = if let Some(refusal) = refusal(config.as_ref())? {
        refusal
    } else if older_than_running(&host, config.as_ref()) {
        OLDER
    } else {
        return Ok(());
    };
    bootc(&["delete-deployment", staged])?;
    bail!(problem)
}

pub fn status(waiting: Option<Channel>) -> Result<String> {
    let host = host()?;
    let configs: Map<String, Value> = digests(&host)
        .filter_map(|digest| Some((digest.to_owned(), image_config(digest)?)))
        .collect();
    Ok(json!({ "host": host, "configs": configs, "waiting": waiting }).to_string())
}

fn layers(config: &Value) -> Option<&Value> {
    config.pointer("/rootfs/diff_ids")
}

fn offered(image: &str) -> Result<Value> {
    Ok(serde_json::from_slice(&run(Command::new("skopeo")
        .args(["--command-timeout", CHECK_TIMEOUT, "inspect", "--config"])
        .arg(format!("docker://{image}")))?)?)
}

fn not_published(error: &anyhow::Error) -> bool {
    let error = error.to_string();
    NOT_PUBLISHED.iter().any(|missing| error.contains(missing))
}

/// Whether the image this system follows has changed from every version on the computer.
fn available(host: &Value) -> Result<bool> {
    let Reference { image, transport } = followed(host)?;
    if transport != REGISTRY {
        return Ok(false);
    }
    let offered = offered(&image)?;
    check(Some(&offered))?;
    if older_than_running(host, Some(&offered)) {
        eprintln!("The update server offers a version older than the running one.");
        return Ok(false);
    }
    let offered = layers(&offered).context("The update server sent no image layers.")?;
    let present = digests(host)
        .filter_map(image_config)
        .any(|config| layers(&config) == Some(offered));
    Ok(!present)
}

/// What to do next: an update on the channel this system follows, or, while it waits for
/// another channel, the move there once that channel has a version at least as new as the
/// running one. A move to the running version under the other channel's tag only retargets the
/// running deployment. Nothing older than the running version is ever offered.
pub enum Next {
    Nothing,
    Update,
    Move(Reference),
    Retarget(Reference),
}

fn update(host: &Value) -> Result<Next> {
    Ok(if available(host)? {
        Next::Update
    } else {
        Next::Nothing
    })
}

fn has_root(host: &Value, slot: &str, config: &Value) -> bool {
    slot_config(host, slot).is_some_and(|present| layers(&present) == layers(config))
}

/// While the system waits for stable it keeps taking nightlies, and moves at the first stable
/// version at least as new as the running one.
pub fn next(waiting: Option<Channel>) -> Result<Next> {
    let host = host()?;
    let Some(channel) = waiting else {
        return update(&host);
    };
    let target = on_channel(&host, channel)?;
    toward(&host, target, channel == Channel::Stable)
}

/// The move to `target` once it has a version at least as new as the running one, or else,
/// when `keep_updating`, an update of what the system follows now.
fn toward(host: &Value, target: Reference, keep_updating: bool) -> Result<Next> {
    let config = match offered(&target.image) {
        Ok(config) => Some(config),
        Err(error) if not_published(&error) => None,
        Err(error) => return Err(error),
    };
    if let Some(config) = &config
        && let Some(refusal) = refusal(Some(config))?
    {
        return if keep_updating {
            update(host)
        } else {
            Err(anyhow!(refusal))
        };
    }
    let reachable = config.filter(|config| {
        !older_than_running(host, Some(config)) && !has_root(host, "staged", config)
    });
    Ok(match reachable {
        Some(config) if has_root(host, "booted", &config) => Next::Retarget(target),
        Some(_) => Next::Move(target),
        None if keep_updating => update(host)?,
        None => Next::Nothing,
    })
}

/// What to do next on a system whose policy names the image it follows: its updates once it
/// follows that image, in its own variant, or the move there. A system only moves to an image
/// its containers policy requires a signature for.
pub fn next_image(image: &str) -> Result<Next> {
    let host = host()?;
    let followed = followed(&host)?;
    let target = Variant::of(&followed.image)
        .reference(image)
        .ok_or_else(|| anyhow!("The policy names {image}, which has no tag to follow."))?;
    if target == followed.image {
        return update(&host);
    }
    if !policy::requires_signature(&target)? {
        bail!("The policy names {image}, which this computer doesn't require a signature for.");
    }
    let target = Reference {
        image: target,
        transport: REGISTRY.to_owned(),
    };
    toward(&host, target, true)
}

/// Whether the channel has a version out, or `None` when the registry couldn't be asked.
pub fn published(channel: Channel) -> Option<bool> {
    let target = on_channel(&host().ok()?, channel).ok()?;
    match offered(&target.image) {
        Ok(config) => Some(storage::supported(Some(&config))),
        Err(error) if not_published(&error) => Some(false),
        Err(error) => {
            eprintln!("Looking for the {} channel: {error:#}", channel.name());
            None
        }
    }
}

fn check_rollback(host: &Value) -> Result<()> {
    check(slot_config(host, "rollback").as_ref())?;
    storage::check_accounts(verity(host, "rollback"))
}

pub fn rollback() -> Result<()> {
    let host = host()?;
    if host.pointer("/spec/bootOrder").and_then(Value::as_str) != Some("rollback") {
        check_rollback(&host)?;
    }
    bootc(&["rollback"]).map(drop)
}

fn start_kept_version() -> Result<()> {
    let host = host()?;
    if older_than_running(&host, slot_config(&host, "rollback").as_ref()) {
        bail!(OLDER);
    }
    check_rollback(&host)?;
    if host.pointer("/spec/bootOrder").and_then(Value::as_str) == Some("rollback") {
        return Ok(());
    }
    bootc(&["rollback"]).map(drop)
}

pub fn apply() -> Result<()> {
    check_staged()?;
    bootc(&["upgrade", "--from-downloaded"]).map(drop)
}

fn pipe() -> Result<(File, OwnedFd)> {
    let mut ends = [0; 2];
    if unsafe { libc::pipe2(ends.as_mut_ptr(), libc::O_CLOEXEC) } != 0 {
        return Err(std::io::Error::last_os_error().into());
    }
    let (read, write) = unsafe { (File::from_raw_fd(ends[0]), OwnedFd::from_raw_fd(ends[1])) };
    Ok((read, write))
}

#[derive(Deserialize)]
pub struct Reference {
    image: String,
    transport: String,
}

fn followed(host: &Value) -> Result<Reference> {
    host.pointer("/spec/image")
        .and_then(|image| Reference::deserialize(image).ok())
        .ok_or_else(|| anyhow!("This system doesn't get its updates from an image."))
}

pub fn followed_channel() -> Result<Option<Channel>> {
    Ok(Channel::of(&followed(&host()?)?.image))
}

fn on_channel(host: &Value, channel: Channel) -> Result<Reference> {
    let Reference { image, transport } = followed(host)?;
    let image = channel
        .reference(&image)
        .ok_or_else(|| anyhow!("This system follows one fixed build of its image."))?;
    Ok(Reference { image, transport })
}

pub fn switch_target(variant: Variant) -> Result<Reference> {
    let Reference { image, transport } = followed(&host()?)?;
    if Variant::of(&image) == variant {
        bail!("This system already uses that image.");
    }
    let image = variant
        .reference(&image)
        .ok_or_else(|| anyhow!("This system follows one fixed build of its image."))?;
    if transport == REGISTRY {
        check(Some(&offered(&image)?))?;
    }
    Ok(Reference { image, transport })
}

/// bootc while it downloads, for stopping it. The process is only signalled while it hasn't
/// been waited for, so its ID can't have passed to another.
#[derive(Clone)]
pub struct Process(Arc<Mutex<Child>>);

impl Process {
    pub fn running(&self) -> bool {
        self.0
            .try_lock()
            .map_or(true, |mut child| matches!(child.try_wait(), Ok(None)))
    }

    pub fn stop(&self) {
        if let Ok(mut child) = self.0.try_lock()
            && let Ok(None) = child.try_wait()
        {
            unsafe { libc::kill(child.id() as i32, libc::SIGTERM) };
        }
    }
}

/// Why a download left no update. One that broke off may work when it's tried again, unlike one
/// that was stopped or refused.
pub struct Failure {
    pub error: anyhow::Error,
    pub broke_off: bool,
}

impl From<anyhow::Error> for Failure {
    fn from(error: anyhow::Error) -> Self {
        Self {
            error,
            broke_off: false,
        }
    }
}

pub struct Fetch {
    process: Process,
    errors: ChildStderr,
    events: File,
    switching: bool,
}

impl Fetch {
    pub fn upgrade() -> Result<Self> {
        Self::start(&["upgrade", "--download-only"], false)
    }

    pub fn switch(target: &Reference) -> Result<Self> {
        Self::start(
            &["switch", "--transport", &target.transport, &target.image],
            true,
        )
    }

    fn start(arguments: &[&str], switching: bool) -> Result<Self> {
        let (events, writer) = pipe()?;
        let source = writer.as_raw_fd();
        let mut command = command(arguments);
        command
            .arg("--quiet")
            .arg(format!("--progress-fd={PROGRESS_FD}"))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        unsafe {
            command.pre_exec(move || {
                if source == PROGRESS_FD {
                    if libc::fcntl(PROGRESS_FD, libc::F_SETFD, 0) == -1 {
                        return Err(std::io::Error::last_os_error());
                    }
                    return Ok(());
                }
                match libc::dup2(source, PROGRESS_FD) {
                    -1 => Err(std::io::Error::last_os_error()),
                    _ => Ok(()),
                }
            });
        }
        let mut child = command.spawn().context("Starting bootc")?;
        drop(writer);
        let errors = child.stderr.take().context("bootc has no error output")?;
        Ok(Self {
            process: Process(Arc::new(Mutex::new(child))),
            errors,
            events,
            switching,
        })
    }

    pub fn process(&self) -> Process {
        self.process.clone()
    }

    pub fn follow(self, mut downloaded: impl FnMut(u64)) -> Result<(), Failure> {
        let mut stderr = self.errors;
        let errors = std::thread::spawn(move || {
            let mut text = Vec::new();
            let _ = stderr.read_to_end(&mut text);
            text
        });
        let mut pull = Pull::default();
        let read = BufReader::new(self.events).lines().try_for_each(|line| {
            if let Some(bytes) = pull.update(&line?) {
                downloaded(bytes);
            }
            std::io::Result::Ok(())
        });
        let status = {
            let mut child = self.process.0.lock().expect("bootc");
            if read.is_err() {
                let _ = child.kill();
            }
            child.wait().context("Waiting for bootc")?
        };
        let errors = errors.join().unwrap_or_default();
        read.context("Following the download")?;
        if !status.success() {
            if status.code().is_none() {
                return Err(anyhow!("The download was stopped.").into());
            }
            if unsigned(&errors) {
                return Err(anyhow!(UNSIGNED).into());
            }
            let text = String::from_utf8_lossy(&errors);
            if self.switching && text.contains(KEPT_TO_GO_BACK_TO) {
                return Ok(start_kept_version()?);
            }
            return Err(Failure {
                error: luft_command::failure(BOOTC, &errors),
                broke_off: !text.contains(FULL),
            });
        }
        Ok(check_staged()?)
    }
}

#[cfg(test)]
mod tests {
    use super::unsigned;

    #[test]
    fn signature_refusals_are_told_apart_from_other_failures() {
        for refused in [
            "Opening image docker://ghcr.io/lantharos/luft:1-nightly: failed to invoke method OpenImage: A signature was required, but no signature exists",
            "failed to invoke method OpenImage: cryptographic signature verification failed: invalid signature when validating ASN.1 encoded signature",
        ] {
            assert!(unsigned(refused.as_bytes()));
        }
        assert!(!unsigned(
            b"Opening image: pinging container registry ghcr.io: connection refused"
        ));
    }
}
