pub mod download;
pub mod extensions;

use std::path::{Path, PathBuf};
use std::process::Command;

use luft_dbus::runtime::block_on;
use luft_i18n::t;
use luft_software::apps::{appimage, flatpak};
use luft_software::progress::Stage;
use luft_software::system::packager;
use luft_software::task::{Exclusive, Task};
use serde::{Deserialize, Serialize};
use specta::Type;

use super::catalog::Kind;
use super::invited;
use super::listing::luft::Luft;
use super::listing::{self, Declared, ExtensionAccess, Format, Listing, Release};
use super::record::{self, Installed};
use super::revocations::{self, Severity};
use super::signed::Age;
use crate::host;
use crate::l10n::L10N;

/// What you saw and agreed to before installing or updating a store app.
#[derive(Deserialize, Serialize, Clone, Debug, Type)]
#[serde(rename_all = "camelCase")]
pub struct Consent {
    pub version: String,
    pub permissions: Option<Declared>,
    pub extension: Option<ExtensionAccess>,
    pub full_access: bool,
}

#[derive(Clone, Copy)]
pub enum Reason {
    Install,
    Update,
}

impl Reason {
    fn query(self) -> &'static str {
        match self {
            Self::Install => "install",
            Self::Update => "update",
        }
    }
}

fn refuse_pulled(listing: &Listing, release: &Release) -> Result<(), String> {
    let list = revocations::refresh().or_else(|error| revocations::current().ok_or(error))?;
    match list.block(&listing.id, Some(&release.version)) {
        Some(block) if block.action == Severity::Block => Err(t!(
            L10N,
            "core-store-pulled",
            name = listing.name(),
            reason = block.note.unwrap_or(block.reason)
        )),
        _ => Ok(()),
    }
}

fn agreed(listing: &Listing, release: &Release, consent: &Consent) -> Result<(), String> {
    if release.version != consent.version
        || release.permissions != consent.permissions
        || release.extension != consent.extension
    {
        return Err(t!(L10N, "core-store-changed", name = listing.name()));
    }
    Ok(())
}

fn full_access_declared() -> Declared {
    Declared {
        x11: false,
        microphone: false,
        camera: false,
        power: false,
        record_windows: false,
        network: true,
        filesystems: Vec::new(),
        devices: Vec::new(),
        talk: Vec::new(),
        own: Vec::new(),
        pipewire: false,
        unsandboxed: Some(String::new()),
    }
}

/// Gives a store AppImage its access after `release` was installed over
/// `previous`. A new app gets what it declares. An update you agreed to
/// because it asks for more gets that too; any other update opens nothing
/// that wasn't open already, so what you took away in Settings stays away.
async fn give_access(
    id: &str,
    release: &Release,
    previous: Option<&Installed>,
    full_access: bool,
) -> Result<(), String> {
    let declaration = |declared: Option<&Declared>| {
        declared
            .cloned()
            .unwrap_or_else(full_access_declared)
            .declaration()
    };
    let after = declaration(release.permissions.as_ref());
    let Some(previous) = previous else {
        return appimage::reset(id, Some(&after), full_access).await;
    };
    if previous.agreed == release.permissions {
        return Ok(());
    }
    let widens = listing::widens(
        release.permissions.as_ref(),
        previous.agreed.as_ref(),
        flatpak::has_full_access(&previous.local).await,
    );
    if widens {
        appimage::grant(id, &after, full_access).await
    } else {
        appimage::narrow(id, &declaration(previous.agreed.as_ref()), &after).await
    }
}

fn install_appimage(
    id: &str,
    release: &Release,
    full_access: bool,
    previous: Option<&Installed>,
    file: &Path,
    task: Task,
) -> Result<String, String> {
    let installed = appimage::install(file, Some(id), task)?;
    if appimage::sandboxed() {
        block_on(give_access(
            &installed.app.id,
            release,
            previous,
            full_access,
        ))?;
    }
    Ok(installed.app.id)
}

/// A Sabine app installs through Sabine's service from its Linux archive,
/// with its launcher entry, icons and file types, and leaves its updates to
/// Schelf.
fn install_sabine(id: &str, archive: &Path, task: Task) -> Result<String, String> {
    task.progress(Stage::Installing, None);
    sabine_service(|command| command.arg("install-store").arg(archive).args(["--id", id]))?;
    Ok(id.to_owned())
}

fn sabine_service(arguments: impl FnOnce(&mut Command) -> &mut Command) -> Result<(), String> {
    let program = host::sabine_service().ok_or_else(|| t!(L10N, "core-store-needs-sabine"))?;
    let output = arguments(&mut Command::new(program))
        .output()
        .map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    Err(String::from_utf8_lossy(&output.stderr).trim().to_owned())
}

fn remove_installed(installed: &Installed) -> Result<(), String> {
    match installed.format {
        Format::Appimage => appimage::remove(&installed.local),
        Format::Sabine => sabine_service(|command| command.args(["remove", &installed.local])),
        Format::LuftExtension => extensions::remove(&installed.local),
    }
}

/// Installs `file`, the artifact of the release on offer, and records it with the
/// access it was installed with. When the app moved to another packaging,
/// such as from Sabine to an AppImage, the old one goes first, since both
/// have the same launcher.
fn place(
    listing: &Listing,
    release: &Release,
    format: Format,
    file: &Path,
    full_access: bool,
    task: Task,
) -> Result<(), String> {
    let previous = record::get(&listing.id);
    if format == Format::Appimage {
        appimage::inspect(file)?;
    }
    let previous = match previous {
        Some(moved) if moved.format != format => {
            remove_installed(&moved)?;
            record::forget(&listing.id)?;
            None
        }
        previous => previous,
    };
    let local = match format {
        Format::Appimage => install_appimage(
            &listing.id,
            release,
            full_access,
            previous.as_ref(),
            file,
            task,
        ),
        Format::Sabine => install_sabine(&listing.id, file, task),
        Format::LuftExtension => extensions::install(&listing.id, &listing.document, file, task),
    }?;
    record::put(
        &listing.id,
        Installed {
            kind: listing.kind,
            format,
            name: listing.name().to_owned(),
            icon: listing.icon.clone(),
            version: release.version.clone(),
            local: local.clone(),
            agreed: release.permissions.clone(),
            agreed_extension: release.extension.clone(),
            sandboxed: listing.sandboxes(release, format),
        },
    )?;
    match previous {
        Some(previous) if left_behind(&previous, &local) => remove_installed(&previous),
        _ => Ok(()),
    }
}

fn left_behind(previous: &Installed, local: &str) -> bool {
    previous.local != local && appimage::find(&previous.local).is_ok()
}

/// Why this computer can't install anything of `listing`.
pub fn unavailable(listing: &Listing) -> String {
    if host::ships(&listing.id) {
        return t!(L10N, "core-store-comes-with-luft", name = listing.name());
    }
    if listing.kind == Kind::Extension && !host::luft() {
        return t!(
            L10N,
            "core-store-extension-needs-luft",
            name = listing.name()
        );
    }
    if let Some(minimum) = listing.needs_luft() {
        return t!(
            L10N,
            "core-store-needs-luft",
            name = listing.name(),
            version = minimum
        );
    }
    let waiting = listing.needs_review();
    if waiting.is_empty() {
        return t!(L10N, "core-store-unavailable", name = listing.name());
    }
    t!(
        L10N,
        "core-store-needs-review",
        name = listing.name(),
        needs = listing::sandbox_lacks(&waiting)
    )
}

/// The file of a store app's release, downloaded and checked, ready to put in
/// place. It's deleted again when it isn't.
struct Downloaded {
    listing: Listing,
    release: Release,
    format: Format,
    file: PathBuf,
    full_access: bool,
}

impl Downloaded {
    fn place(&self, task: Task) -> Result<(), String> {
        place(
            &self.listing,
            &self.release,
            self.format,
            &self.file,
            self.full_access,
            task,
        )
    }
}

impl Drop for Downloaded {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.file);
    }
}

/// What installing or updating a store app downloaded, before it changes
/// anything. Updating an app another took the place of brings that one and
/// removes this one.
#[derive(Default)]
pub struct Fetched {
    download: Option<Downloaded>,
    replaces: Option<String>,
    claims: Vec<Exclusive>,
}

impl Fetched {
    pub fn place(self, task: Task) -> Result<(), String> {
        if let Some(download) = &self.download {
            download.place(task)?;
        }
        match &self.replaces {
            Some(id) => remove(id),
            None => Ok(()),
        }
    }
}

/// Downloads what installing or updating `id` from schelf.store needs, as you
/// agreed to in `consent`, without changing anything yet. An update something
/// else just finished needs nothing.
pub fn fetch(id: &str, consent: &Consent, reason: Reason, task: Task) -> Result<Fetched, String> {
    let claim = task.claim(id)?;
    task.progress(Stage::Preparing, None);
    let updating = matches!(reason, Reason::Update);
    let installed = record::get(id);
    if updating && installed.is_none() {
        return Ok(Fetched::default());
    }
    let listing = listing::fetch(id, Age::Current)?;
    if let (true, Some(replacement)) = (updating, &listing.replaced_by) {
        let mut fetched = match record::get(&replacement.id) {
            Some(_) => Fetched::default(),
            None => fetch(&replacement.id, consent, Reason::Install, task)?,
        };
        fetched.replaces = Some(id.to_owned());
        fetched.claims.push(claim);
        return Ok(fetched);
    }
    let offer = installed
        .as_ref()
        .map_or_else(
            || listing.release(false),
            |installed| listing.update(&installed.version, installed.inside_luft()),
        )
        .ok_or_else(|| unavailable(&listing))?;
    let offer =
        match offer.format {
            Format::Sabine if host::sabine_service().is_none() => offer
                .portable(listing.platforms())
                .ok_or_else(|| t!(L10N, "core-store-app-needs-sabine", name = listing.name()))?,
            _ => offer,
        };
    if updating && installed.is_some_and(|installed| installed.is(&listing, &offer)) {
        return Ok(Fetched::default());
    }
    if offer.format == Format::LuftExtension {
        packager()?;
    }
    agreed(&listing, offer.release, consent)?;
    refuse_pulled(&listing, offer.release)?;
    let file = download::verified(&listing.id, offer.artifact, reason.query(), task)
        .map_err(|error| invited::turned_down(&listing.id, error))?;
    let (release, format) = (offer.release.clone(), offer.format);
    Ok(Fetched {
        download: Some(Downloaded {
            listing,
            release,
            format,
            file,
            full_access: consent.full_access,
        }),
        replaces: None,
        claims: vec![claim],
    })
}

/// Downloads the release `id` moves to with the version of Luft waiting for
/// the next restart, as you agreed to in `consent`, to install at its start.
pub fn download_ahead(id: &str, consent: &Consent, task: Task) -> Result<(), String> {
    let _claim = task.claim(id)?;
    task.progress(Stage::Preparing, None);
    let listing = listing::fetch(id, Age::Current)?;
    let installed = record::get(id).ok_or_else(|| t!(L10N, "core-not-installed"))?;
    let offer = listing
        .update_for(Luft::Staged, &installed.version, installed.inside_luft())
        .ok_or_else(|| unavailable(&listing))?;
    agreed(&listing, offer.release, consent)?;
    refuse_pulled(&listing, offer.release)?;
    download::ahead(offer.artifact, task)
}

/// What installing `id` from schelf.store asks for now, which an organization agrees to for
/// the people it gives the app to.
pub fn offered(id: &str) -> Result<Consent, String> {
    let listing = listing::fetch(id, Age::Current)?;
    let release = listing
        .release(false)
        .ok_or_else(|| unavailable(&listing))?
        .release;
    Ok(Consent {
        version: release.version.clone(),
        permissions: release.permissions.clone(),
        extension: release.extension.clone(),
        full_access: release
            .permissions
            .as_ref()
            .is_none_or(|declared| declared.unsandboxed.is_some()),
    })
}

/// Installs a store app from the copy of its listing and its
/// file that came with the system, next to each other in one folder, unless
/// it's already installed from the store. Nothing goes online.
pub fn install_shipped(path: &Path, task: Task) -> Result<(), String> {
    let listing = Listing::read(path)?;
    if record::get(&listing.id).is_some() {
        return Ok(());
    }
    let offer = listing
        .shipped()
        .ok_or_else(|| t!(L10N, "core-store-no-file", name = listing.name()))?;
    let (release, format) = (offer.release.clone(), offer.format);
    let file = download::shipped(path, &listing.id, offer.artifact)?;
    let full_access = release
        .permissions
        .as_ref()
        .is_none_or(|declared| declared.unsandboxed.is_some());
    let download = Downloaded {
        listing,
        release,
        format,
        file,
        full_access,
    };
    download.place(task)
}

pub fn remove(id: &str) -> Result<(), String> {
    let installed = record::get(id).ok_or_else(|| t!(L10N, "core-not-installed"))?;
    remove_installed(&installed)?;
    record::forget(id)
}
