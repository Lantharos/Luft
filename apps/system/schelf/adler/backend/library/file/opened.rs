use adler::Type;
use luft_software::apps::flatpak::Permissions;
use luft_software::system::repositories::Described;
use schelf_core::files::{OnFlathub, OpenedFile};
use schelf_core::library::sources::CheckedSource;
use schelf_core::operations::Job;
use serde::Serialize;
use url::{Position, Url};

use crate::text::{Block, plain};

#[derive(Serialize, Type, Clone, Copy, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub enum FileKind {
    FlatpakRef,
    FlatpakBundle,
    FlatpakRepo,
    Package,
    Deb,
    AppImage,
    AppFolder,
    #[default]
    Program,
}

/// The source a package brings along, for its updates.
#[derive(Serialize, Type, Clone, PartialEq)]
pub struct Repository {
    added: bool,
    described: Described,
}

/// A file with an app, a source of apps or a program inside.
#[derive(Serialize, Type, Clone, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    pub kind: FileKind,
    path: String,
    /// What to call it, or the name of the file.
    name: String,
    package: Option<String>,
    id: Option<String>,
    version: Option<String>,
    branch: Option<String>,
    /// The Flatpak runtime it needs.
    runtime: Option<String>,
    license: Option<String>,
    publisher: Option<String>,
    summary: Option<String>,
    description: Vec<Block>,
    size: Option<u64>,
    icon: Option<String>,
    /// The file name of its menu entry.
    desktop: Option<String>,
    homepage: Option<String>,
    /// The address it's installed from.
    url: Option<String>,
    /// The address it came from, or that its updates come from.
    origin: Option<String>,
    /// The host of either address.
    host: Option<String>,
    /// Whether it opens windows, rather than writing to a terminal.
    graphical: bool,
    installed: bool,
    pub runs_here: bool,
    /// Whether it's signed with a key this computer trusts.
    verified: bool,
    /// Why it asks to run outside a sandbox, when it does.
    unsandboxed: Option<String>,
    permissions: Option<Permissions>,
    repository: Option<Repository>,
    repository_error: Option<String>,
    flathub: Option<OnFlathub>,
    /// Whether Schelf can install it.
    installable: bool,
    /// What a store would list the same app as.
    listing: Option<String>,
}

fn host(address: &str) -> Option<String> {
    let url = Url::parse(address).ok().filter(Url::has_host)?;
    Some(url[Position::BeforeHost..Position::AfterPort].to_owned())
}

/// The description, unless it only repeats the summary.
fn described(description: &str, summary: &str) -> Vec<Block> {
    if description == summary {
        Vec::new()
    } else {
        plain(description)
    }
}

fn repository(source: &CheckedSource) -> Repository {
    Repository {
        added: source.added,
        described: source.described.clone(),
    }
}

impl From<&OpenedFile> for Opened {
    fn from(file: &OpenedFile) -> Self {
        let mut opened = read(file);
        let address = opened.url.as_deref().or(opened.origin.as_deref());
        opened.host = address.and_then(host);
        let listed = match opened.kind {
            FileKind::FlatpakBundle => opened.id.as_deref(),
            _ => opened
                .desktop
                .as_deref()
                .map(|desktop| desktop.trim_end_matches(".desktop")),
        };
        opened.listing = listed
            .filter(|id| id.matches('.').count() >= 2 && gio::Application::id_is_valid(id))
            .map(str::to_owned);
        opened
    }
}

fn read(file: &OpenedFile) -> Opened {
    let common = Opened {
        graphical: true,
        runs_here: true,
        installable: true,
        ..Opened::default()
    };
    match file {
        OpenedFile::FlatpakRef {
            path,
            id,
            title,
            branch,
            url,
            runtime: _,
            summary,
            homepage,
        } => Opened {
            kind: FileKind::FlatpakRef,
            path: path.clone(),
            name: title.clone(),
            id: Some(id.clone()),
            branch: branch.clone(),
            url: Some(url.clone()).filter(|url| !url.is_empty()),
            summary: summary.clone(),
            homepage: homepage.clone(),
            ..common
        },
        OpenedFile::FlatpakBundle {
            path,
            id,
            title,
            branch,
            summary,
            developer,
            icon,
            size,
            runtime,
            origin,
            permissions,
        } => Opened {
            kind: FileKind::FlatpakBundle,
            path: path.clone(),
            name: title.clone(),
            id: Some(id.clone()),
            branch: Some(branch.clone()),
            summary: summary.clone(),
            publisher: developer.clone(),
            icon: icon.clone(),
            size: Some(*size),
            runtime: runtime.clone(),
            origin: origin.clone(),
            permissions: permissions.clone(),
            ..common
        },
        OpenedFile::FlatpakRepo {
            path,
            name: _,
            title,
            url,
            summary,
            homepage,
        } => Opened {
            kind: FileKind::FlatpakRepo,
            path: path.clone(),
            name: title.clone(),
            url: Some(url.clone()),
            summary: summary.clone(),
            homepage: homepage.clone(),
            ..common
        },
        OpenedFile::Package {
            path,
            package,
            version,
            summary,
            description,
            license,
            homepage,
            vendor,
            size,
            installed,
            desktop,
            repository: source,
            repository_error,
            verified,
        } => Opened {
            kind: FileKind::Package,
            path: path.clone(),
            name: package.clone(),
            package: Some(package.clone()),
            version: Some(version.clone()),
            summary: Some(summary.clone()),
            description: described(description, summary),
            license: Some(license.clone()),
            homepage: homepage.clone(),
            publisher: vendor.clone(),
            size: Some(*size),
            installed: *installed,
            desktop: desktop.clone(),
            repository: source.as_ref().map(repository),
            repository_error: repository_error.clone(),
            verified: *verified,
            ..common
        },
        OpenedFile::Deb {
            path,
            package,
            name,
            version,
            summary,
            description,
            homepage,
            maintainer,
            size,
            desktop,
            icon,
            installed,
            runs_here,
            flathub,
        } => Opened {
            kind: FileKind::Deb,
            path: path.clone(),
            name: name.clone(),
            package: Some(package.clone()),
            version: Some(version.clone()),
            summary: Some(summary.clone()),
            description: described(description, summary),
            homepage: homepage.clone(),
            publisher: maintainer.clone(),
            size: Some(*size),
            desktop: desktop.clone(),
            icon: icon.clone(),
            installed: *installed,
            runs_here: *runs_here,
            installable: *runs_here,
            flathub: flathub.clone(),
            ..common
        },
        OpenedFile::AppImage {
            path,
            name,
            summary,
            version,
            icon,
            size,
            desktop,
            permissions,
            unsandboxed,
        } => Opened {
            kind: FileKind::AppImage,
            path: path.clone(),
            name: name.clone(),
            summary: summary.clone(),
            version: version.clone(),
            icon: icon.clone(),
            size: Some(*size),
            desktop: desktop.clone(),
            permissions: permissions.clone(),
            unsandboxed: unsandboxed.clone(),
            ..common
        },
        OpenedFile::Program {
            path,
            name,
            size,
            origin,
            graphical,
            runs_here,
            blocked: _,
        } => Opened {
            kind: FileKind::Program,
            path: path.clone(),
            name: name.clone(),
            size: Some(*size),
            origin: origin.clone(),
            graphical: *graphical,
            runs_here: *runs_here,
            installable: false,
            ..common
        },
        OpenedFile::AppFolder {
            path,
            name,
            summary,
            version,
            icon,
            size,
            graphical,
            runs_here,
            blocked: _,
        } => Opened {
            kind: FileKind::AppFolder,
            path: path.clone(),
            name: name.clone(),
            summary: summary.clone(),
            version: version.clone(),
            icon: icon.clone(),
            size: Some(*size),
            graphical: *graphical,
            runs_here: *runs_here,
            installable: *runs_here,
            ..common
        },
    }
}

/// What installs the file, if it can be installed here.
pub fn job(file: OpenedFile) -> Option<Job> {
    Some(match file {
        OpenedFile::FlatpakRef { path, .. } => Job::InstallFlatpakRef { path: path.into() },
        OpenedFile::FlatpakBundle { path, .. } => Job::InstallFlatpakBundle { path: path.into() },
        OpenedFile::FlatpakRepo { path, name, .. } => Job::AddFlatpakRepo {
            path: path.into(),
            name,
        },
        OpenedFile::AppImage {
            path, unsandboxed, ..
        } => Job::InstallAppImage {
            path: path.into(),
            full_access: unsandboxed.is_some(),
        },
        OpenedFile::Package {
            path,
            package,
            repository,
            ..
        } => Job::InstallSystemPackageFile {
            path,
            package,
            repository: repository.map(|source| source.draft),
        },
        OpenedFile::AppFolder {
            path,
            runs_here: true,
            ..
        } => Job::InstallFolder { path: path.into() },
        OpenedFile::Deb {
            path,
            runs_here: true,
            ..
        } => Job::InstallDeb { path: path.into() },
        _ => return None,
    })
}
