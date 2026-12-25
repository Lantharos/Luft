//! Command-line tools from schelf.store: one program each, checked against
//! the index the store signs for it and installed for you in `~/.local/bin`.

mod record;
mod unpack;

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::time::Duration;

use luft_i18n::t;
use luft_software::http::missing;
use luft_software::progress::Stage;
use luft_software::task::{Exclusive, Task};
use schelf_publish::tools::{self as names, File, Handle, Release, STORE_TOOL, ToolIndex};

use crate::host;
use crate::l10n::L10N;
use crate::parallel::at_once;
use crate::store::install::download::{self, Published};
use crate::store::revocations::{self, Severity};
use crate::store::signed::{self, Age};
use crate::store::updates::Unchecked;
use crate::store::{DOWNLOADS, device, invited};

pub use record::{InstalledTool, all as installed, get};

pub const STABLE: &str = "stable";
const FRESH: Duration = Duration::from_secs(60);

#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
const TARGET: &str = "linux-x86_64";
#[cfg(all(target_os = "linux", target_arch = "aarch64"))]
const TARGET: &str = "linux-aarch64";
#[cfg(all(target_os = "macos", target_arch = "aarch64"))]
const TARGET: &str = "macos-aarch64";
#[cfg(all(target_os = "macos", target_arch = "x86_64"))]
const TARGET: &str = "macos-x86_64";

/// The folder tools are installed in: `SCHELF_BIN`, as the install script
/// takes it, or `~/.local/bin`.
pub fn folder() -> PathBuf {
    std::env::var_os("SCHELF_BIN")
        .filter(|folder| !folder.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join(".local/bin"))
}

/// A tool as schelf.store lists it, on the channel you get it from.
pub struct Tool {
    pub index: ToolIndex,
    pub channel: String,
}

impl Tool {
    /// The release this computer gets and its file, when there's one for it.
    pub fn offer(&self) -> Option<(&Release, &File)> {
        self.index
            .release_for(&self.channel, device::draw(), TARGET)
    }

    /// Who publishes it, as you're told before installing it.
    pub fn publisher(&self) -> &str {
        &self.index.publisher.name
    }
}

fn index(path: &str, session: Option<&str>) -> Result<Option<ToolIndex>, String> {
    let read = match session {
        Some(session) => signed::fetch_invited(path, Age::Within(FRESH), session),
        None => signed::fetch(path, Age::Within(FRESH)),
    };
    match read {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map(Some)
            .map_err(|error| error.to_string()),
        Err(error) if error == missing() => Ok(None),
        Err(error) => Err(error),
    }
}

/// The tool `handle` names, a bare name or `publisher/name`, on `channel`;
/// none when schelf.store has no tool by it. An invite-only channel is read
/// with your schelf.store sign-in.
pub fn find(handle: &str, channel: &str) -> Result<Option<Tool>, String> {
    let Some(asked) = names::handle(handle) else {
        return Ok(None);
    };
    let Some(public) = index(&names::index_path(asked), None)? else {
        return Ok(None);
    };
    let now = public.channel_now(channel).to_owned();
    if public.releases.iter().any(|release| release.channel == now) || now == STABLE {
        return Ok(Some(Tool {
            index: public,
            channel: now,
        }));
    }
    let path = names::invited_index_path(&public.publisher.slug, &public.name, &now);
    let session = invited::session_for(&format!("{DOWNLOADS}{path}"))?;
    Ok(index(&path, session.as_deref())?.map(|index| Tool {
        index,
        channel: now,
    }))
}

/// Whether `handle` is the address of a tool rather than a bare name.
pub fn is_address(handle: &str) -> bool {
    matches!(names::handle(handle), Some(Handle::Address(_)))
}

fn is_schelf(tool: &ToolIndex) -> bool {
    tool.address == names::address(STORE_TOOL.publisher, STORE_TOOL.name)
}

/// Why `tool` can't be installed here, when it can't.
pub fn refused(tool: &Tool) -> Option<String> {
    let name = &tool.index.name;
    if is_schelf(&tool.index) && host::luft() {
        return Some(t!(L10N, "core-tool-comes-with-luft"));
    }
    let place = folder().join(name);
    let ours = get(name).is_some_and(|installed| installed.address == tool.index.address);
    if place.exists() && !ours {
        return Some(t!(
            L10N,
            "core-tool-taken",
            path = place.display().to_string()
        ));
    }
    tool.offer().is_none().then(|| {
        t!(
            L10N,
            "core-tool-no-channel",
            tool = tool.index.address.as_str(),
            channel = tool.channel.as_str()
        )
    })
}

fn pulled(tool: &ToolIndex, release: &Release) -> Result<(), String> {
    let list = revocations::refresh().or_else(|error| revocations::current().ok_or(error))?;
    match list.block(&tool.project.id, Some(&release.version)) {
        Some(block) if block.action == Severity::Block => Err(t!(
            L10N,
            "core-tool-pulled",
            tool = tool.address.as_str(),
            version = release.version.as_str(),
            reason = block.note.unwrap_or(block.reason)
        )),
        _ => Ok(()),
    }
}

/// Puts `program` in place as `place` in one step, so `place` is always
/// either the old program or the new one, also when it's running.
fn put_in_place(program: &Path, place: &Path) -> Result<(), String> {
    fs::set_permissions(program, fs::Permissions::from_mode(0o755))
        .and_then(|()| fs::rename(program, place))
        .map_err(|error| error.to_string())
}

/// A tool's file, downloaded and checked against the index, ready to put in
/// place. It's deleted again when it isn't.
pub struct Fetched {
    tool: Tool,
    release: Release,
    file: File,
    download: PathBuf,
    _claim: Exclusive,
}

impl Drop for Fetched {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.download);
    }
}

impl Fetched {
    pub fn place(self) -> Result<(), String> {
        let placed = place(
            &self.tool,
            &self.release,
            &self.file,
            &self.download,
            &folder(),
        )?;
        record::put(&self.tool.index.name, placed)
    }
}

/// Downloads the tool at `address` from `channel`, as the signed index lists
/// it now, to install or update it.
pub fn fetch(address: &str, channel: &str, reason: &str, task: Task) -> Result<Fetched, String> {
    task.progress(Stage::Preparing, None);
    let tool = find(address, channel)?.ok_or_else(|| t!(L10N, "core-tool-gone"))?;
    if let Some(refusal) = refused(&tool) {
        return Err(refusal);
    }
    let (release, file) = tool
        .offer()
        .ok_or_else(|| t!(L10N, "core-tool-no-version"))?;
    pulled(&tool.index, release)?;
    let name = format!("tool-{}", tool.index.name);
    let claim = task.claim(&name)?;
    let download = download::published_file(
        &name,
        &Published {
            url: &file.url,
            size: file.size,
            sha256: &file.sha256,
        },
        &format!("reason={reason}"),
        task,
    )?;
    let (release, file) = (release.clone(), file.clone());
    Ok(Fetched {
        tool,
        release,
        file,
        download,
        _claim: claim,
    })
}

/// Puts the program in `download`, the file of `release` that was checked
/// against the index, into `folder` as the tool's name.
fn place(
    tool: &Tool,
    release: &Release,
    file: &File,
    download: &Path,
    folder: &Path,
) -> Result<InstalledTool, String> {
    let name = &tool.index.name;
    fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    let staged = folder.join(format!(".{name}.partial"));
    let path = folder.join(name);
    unpack::program(download, &file.kind, &staged)
        .and_then(|()| put_in_place(&staged, &path))
        .inspect_err(|_| {
            let _ = fs::remove_file(&staged);
        })?;
    Ok(InstalledTool {
        address: tool.index.address.clone(),
        project: tool.index.project.id.clone(),
        publisher: tool.index.publisher.name.clone(),
        version: release.version.clone(),
        channel: tool.channel.clone(),
        path,
        sha256: file.sha256.clone(),
    })
}

pub fn remove(name: &str) -> Result<(), String> {
    let tool = get(name).ok_or_else(|| t!(L10N, "core-not-installed"))?;
    match fs::remove_file(&tool.path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            return Err(error.to_string());
        }
        _ => {}
    }
    record::forget(name)
}

/// A newer release of an installed tool.
pub struct ToolUpdate {
    pub name: String,
    pub address: String,
    pub from: String,
    pub to: String,
}

fn update(name: &str, installed: &InstalledTool) -> Result<Option<ToolUpdate>, String> {
    let Some(tool) = find(&installed.address, &installed.channel)? else {
        return Ok(None);
    };
    Ok(tool
        .offer()
        .filter(|(release, _)| release.version != installed.version)
        .map(|(release, _)| ToolUpdate {
            name: name.to_owned(),
            address: installed.address.clone(),
            from: installed.version.clone(),
            to: release.version.clone(),
        }))
}

/// The tools with another release for this computer than the one installed,
/// and those that couldn't be checked.
pub fn updates() -> (Vec<ToolUpdate>, Vec<Unchecked>) {
    let tools: Vec<(String, InstalledTool)> = installed().into_iter().collect();
    let looked = at_once(&tools, |(name, installed)| update(name, installed));
    let mut found = Vec::new();
    let mut unchecked = Vec::new();
    for ((name, _), result) in tools.into_iter().zip(looked) {
        match result {
            Ok(update) => found.extend(update),
            Err(reason) => unchecked.push(Unchecked { name, reason }),
        }
    }
    (found, unchecked)
}

/// Downloads the newest release of the installed tool `name`.
pub fn fetch_update(name: &str, task: Task) -> Result<Fetched, String> {
    let installed = get(name).ok_or_else(|| t!(L10N, "core-not-installed"))?;
    fetch(&installed.address, &installed.channel, "update", task)
}

/// Remembers this program as the tool `lantharos/schelf` when the install
/// script put it in the tools' folder, so it updates like any other tool.
/// Luft's own copy comes with the system instead.
pub fn adopt_self(version: &str) {
    let name = STORE_TOOL.name;
    let place = folder().join(name);
    let running = std::env::current_exe().ok();
    if host::luft() || get(name).is_some() || running != fs::canonicalize(&place).ok() {
        return;
    }
    let _ = record::put(
        name,
        InstalledTool {
            address: names::address(STORE_TOOL.publisher, name),
            project: names::address(STORE_TOOL.publisher, name).replace('/', "."),
            publisher: "Lantharos".to_owned(),
            version: version.to_owned(),
            channel: STABLE.to_owned(),
            path: place,
            sha256: String::new(),
        },
    );
}

#[cfg(test)]
mod tests;
