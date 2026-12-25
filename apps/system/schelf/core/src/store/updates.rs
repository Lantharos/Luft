use std::collections::HashSet;

use luft_dbus::runtime::block_on;
use luft_software::apps::flatpak::{self, Permissions};
use luft_software::http::missing;
use serde::Serialize;
use specta::Type;

use super::catalog::Kind;
use super::install::{Consent, download};
use super::listing::luft::Luft;
use super::listing::{self, ExtensionAccess, Format, Listing, Offer};
use super::record::{self, Installed};
use super::revocations::{self, Severity};
use super::sabine;
use super::signed::Age;
use crate::parallel::at_once;

/// A newer release of a store app than the one installed.
#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct StoreUpdate {
    pub id: String,
    pub kind: Kind,
    pub format: Format,
    pub name: String,
    pub icon: Option<String>,
    pub local: String,
    pub from: String,
    pub to: String,
    pub size: u64,
    pub consent: Consent,
    /// How the release installs, which another app in this one's place may
    /// do differently.
    pub installer: Format,
    /// What the release can use in its sandbox, when it runs in one.
    pub access: Option<Permissions>,
    /// Whether schelf.store approved the extension's release to run inside
    /// Luft.
    pub in_shell: bool,
    /// Whether it asks for more than you agreed to, so it waits for you.
    /// Moving an extension inside Luft always does.
    pub widens: bool,
    /// The name of the app that took this one's place, which the update
    /// moves you to.
    pub replacement: Option<String>,
    /// Whether it's an extension in a sandbox that schelf.store approved to
    /// run inside Luft, where the update moves it.
    pub moves_inside: bool,
    /// Whether it's an extension inside Luft whose approval schelf.store took
    /// back, which the update moves into a sandbox.
    pub moves_out: bool,
    /// Whether its file is on this computer already, so installing it
    /// downloads nothing.
    #[serde(skip)]
    pub at_hand: bool,
}

impl StoreUpdate {
    /// What the installed app is listed under.
    pub fn key(&self) -> String {
        match self.format {
            Format::Appimage => format!("appimage/{}", self.local),
            Format::Sabine => format!("sabine/{}", self.id),
            Format::LuftExtension => format!("extension/{}", self.id),
        }
    }
}

fn widens_extension(after: Option<&ExtensionAccess>, before: Option<&ExtensionAccess>) -> bool {
    match (after, before) {
        (Some(after), Some(before)) => after.widens(before),
        (Some(_), None) => true,
        (None, _) => false,
    }
}

/// Whether you let the installed app run outside a sandbox: a Sabine app
/// always does, an AppImage when you gave it full access.
async fn full_access(installed: &Installed) -> bool {
    match installed.format {
        Format::Sabine => true,
        Format::Appimage => flatpak::has_full_access(&installed.local).await,
        Format::LuftExtension => false,
    }
}

fn fetch(id: &str) -> Result<Option<Listing>, String> {
    match listing::fetch(id, Age::Current) {
        Err(error) if error == missing() => Ok(None),
        listing => listing.map(Some),
    }
}

/// The listing an installed app updates from: its own, or the one of the app
/// that took its place.
fn source(id: &str) -> Result<Option<Listing>, String> {
    let Some(listing) = fetch(id)? else {
        return Ok(None);
    };
    match &listing.replaced_by {
        Some(replacement) => fetch(&replacement.id),
        None => Ok(Some(listing)),
    }
}

fn update(id: &str, installed: &Installed, listing: &Listing, luft: Luft) -> Option<StoreUpdate> {
    let replacing = listing.id != id;
    if luft == Luft::Staged && (replacing || !listing.goes_with(luft)) {
        return None;
    }
    let Offer {
        release,
        artifact,
        format,
    } = listing.update_for(
        luft,
        &installed.version,
        !replacing && installed.inside_luft(),
    )?;
    let pulled = revocations::current()
        .and_then(|list| list.block(&listing.id, Some(&release.version)))
        .is_some_and(|block| block.action == Severity::Block);
    let moves_inside = !replacing
        && installed.sandboxed
        && listing.runs_in_shell(release)
        && !listing::newer(&installed.version, &release.version);
    let moves_out = !replacing && installed.inside_luft() && !listing.runs_in_shell(release);
    if pulled
        || !(replacing
            || moves_inside
            || moves_out
            || listing::newer(&release.version, &installed.version))
    {
        return None;
    }
    let replacement_installed = replacing && record::get(&listing.id).is_some();
    let full_access = block_on(full_access(installed));
    Some(StoreUpdate {
        widens: match (installed.format, format) {
            _ if moves_inside => true,
            _ if moves_out => false,
            _ if replacement_installed => false,
            (from, to) if from != to => true,
            (Format::LuftExtension, _) => widens_extension(
                release.extension.as_ref(),
                installed.agreed_extension.as_ref(),
            ),
            _ => listing::widens(
                release.permissions.as_ref(),
                installed.agreed.as_ref(),
                full_access,
            ),
        },
        consent: Consent {
            version: release.version.clone(),
            permissions: release.permissions.clone(),
            extension: release.extension.clone(),
            full_access,
        },
        installer: format,
        access: release.sandbox(),
        in_shell: listing.runs_in_shell(release),
        size: if replacement_installed {
            0
        } else {
            artifact.size
        },
        to: release.version.clone(),
        icon: listing.icon.clone(),
        replacement: replacing.then(|| listing.name().to_owned()),
        moves_inside,
        moves_out,
        at_hand: download::at_hand(artifact),
        name: installed.name.clone(),
        kind: installed.kind,
        format: installed.format,
        local: installed.local.clone(),
        from: installed.version.clone(),
        id: id.to_owned(),
    })
}

/// An app or tool that couldn't be checked for updates, and why.
pub struct Unchecked {
    pub name: String,
    pub reason: String,
}

/// What the installed store apps can move to.
#[derive(Default)]
pub struct Checked {
    /// The apps with a release this device may have now.
    pub updates: Vec<StoreUpdate>,
    /// Luft's own apps that move to a newer release together with the
    /// version of Luft waiting for the next restart.
    pub ahead: Vec<StoreUpdate>,
    pub unchecked: Vec<Unchecked>,
}

pub fn check() -> Checked {
    let apps: Vec<(String, Installed)> = record::all().into_iter().collect();
    let staged = Luft::Staged.digest().is_some();
    let looked = at_once(&apps, |(id, installed)| {
        source(id).map(|listing| {
            listing.map_or((None, None), |listing| {
                let to = |luft| update(id, installed, &listing, luft);
                (
                    to(Luft::Running),
                    staged.then(|| to(Luft::Staged)).flatten(),
                )
            })
        })
    });
    let mut checked = Checked::default();
    for ((_, installed), result) in apps.into_iter().zip(looked) {
        match result {
            Ok((now, ahead)) => {
                checked.updates.extend(now);
                checked.ahead.extend(ahead);
            }
            Err(reason) => checked.unchecked.push(Unchecked {
                name: installed.name,
                reason,
            }),
        }
    }
    checked
}

/// The names of the apps installed through Sabine that the Sabine on this
/// computer won't run, out of those not `updating` to a release it runs.
pub fn stranded<'a>(updating: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    let updating: HashSet<&str> = updating.into_iter().collect();
    record::all()
        .into_iter()
        .filter(|(id, installed)| {
            installed.format == Format::Sabine
                && !updating.contains(id.as_str())
                && sabine::refuses(&installed.local)
        })
        .map(|(_, installed)| installed.name)
        .collect()
}
