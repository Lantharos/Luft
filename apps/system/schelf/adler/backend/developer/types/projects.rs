use std::collections::BTreeMap;

use adler::Type;
use schelf_core::store::catalog::Kind;
use serde::{Deserialize, Serialize};

/// The systems a file runs on.
#[derive(Serialize, Deserialize, Type, Clone, Copy)]
pub enum Platform {
    #[serde(rename = "linux-x86_64")]
    Linux,
    #[serde(rename = "linux-aarch64")]
    LinuxArm,
    #[serde(rename = "windows-x86_64")]
    Windows,
    #[serde(rename = "windows-aarch64")]
    WindowsArm,
    #[serde(rename = "macos-aarch64")]
    MacosApple,
    #[serde(rename = "macos-x86_64")]
    MacosIntel,
    #[serde(rename = "macos-universal")]
    Macos,
    #[serde(rename = "android")]
    Android,
    #[serde(rename = "luft")]
    Luft,
    #[serde(rename = "luft-x86_64")]
    LuftIntel,
    #[serde(rename = "luft-aarch64")]
    LuftArm,
    #[serde(rename = "any", other)]
    Any,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum ProjectFormat {
    Sabine,
    #[serde(rename = "appimage")]
    AppImage,
    LuftExtension,
    Files,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Visibility {
    Listed,
    Unlisted,
}

/// Something a publisher has in the store.
#[derive(Serialize, Deserialize, Type)]
pub struct ListedProject {
    id: String,
    kind: Kind,
    format: ProjectFormat,
    name: String,
    icon: Option<String>,
    version: Option<String>,
    visibility: Visibility,
    installs_7d: u32,
}

/// Files that belong together in a release.
#[derive(Serialize, Deserialize, Type)]
pub struct Part {
    files: Vec<String>,
    platforms: Vec<Platform>,
    /// The command it installs.
    tool: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum Telemetry {
    None,
    OptIn,
    OptOut,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum Intelligence {
    None,
    OnDevice,
    Online,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Privacy {
    telemetry: Telemetry,
    ads: bool,
    ai: Intelligence,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum DomainStatus {
    Proving,
    Connecting,
    Active,
    Paused,
}

#[derive(Serialize, Deserialize, Type)]
pub struct DomainRecord {
    r#type: String,
    name: String,
    value: String,
}

/// A domain of the publisher's own that files are served from.
#[derive(Serialize, Deserialize, Type)]
pub struct Domain {
    domain: String,
    status: DomainStatus,
    /// What has to be at its name servers.
    records: Vec<DomainRecord>,
    /// What's still missing, in words.
    waiting: Option<String>,
    checked_at: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum ShortName {
    Resolves,
    Paused,
    Free,
    Taken,
    Reserved,
}

/// A command a project installs.
#[derive(Serialize, Deserialize, Type)]
pub struct Tool {
    name: String,
    part: Option<String>,
    address: String,
    /// Whether its name alone finds it.
    short: ShortName,
    /// The command line that installs it.
    install: String,
    /// The one for computers with Schelf.
    add: String,
    /// The project it's from, in a list of several projects' commands.
    project_name: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct ProjectDetails {
    #[serde(flatten)]
    app: ListedProject,
    repository: Option<String>,
    licence: Option<String>,
    platforms: Option<Vec<Platform>>,
    parts: BTreeMap<String, Part>,
    privacy: Option<Privacy>,
    domain: Option<Domain>,
}

/// An address an updater in the app asks for new versions.
#[derive(Serialize, Deserialize, Type)]
pub struct Feed {
    part: Option<String>,
    url: String,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Links {
    page: String,
    latest: String,
    json: String,
    feeds: Vec<Feed>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct ReleaseChannel {
    name: String,
    /// How many releases it keeps.
    keep: Option<u32>,
    /// Whether a release goes out to more and more people.
    gradual: bool,
    /// The channel people get releases from since this one ended.
    ended_into: Option<String>,
    invite_only: bool,
}

/// A workflow that may publish.
#[derive(Serialize, Deserialize, Type)]
pub struct TrustedPublisher {
    repository: String,
    workflow: String,
    environment: Option<String>,
}

#[derive(Serialize, Deserialize, Type)]
pub struct Project {
    app: ProjectDetails,
    tools: Vec<Tool>,
    links: Links,
    channels: Vec<ReleaseChannel>,
    trusted_publishers: Vec<TrustedPublisher>,
}
