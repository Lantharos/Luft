use serde::{Deserialize, Serialize};
use specta::Type;

/// Goes up whenever the service and what calls it stop understanding each
/// other's older side.
pub const VERSION: u32 = 1;

pub const NIGHTLY: &str = "ghcr.io/lantharos/luft:1-nightly";
pub const STABLE: &str = "ghcr.io/lantharos/luft:1";

/// What this computer can give a machine.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Host {
    /// The memory a machine sees unless it's limited, the most a limit can be.
    pub memory_mb: u32,
    pub processors: u32,
    /// Luft images built on this computer, newest first.
    pub images: Vec<String>,
    /// Whether machines can get this computer's graphics card.
    pub graphics: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Luft,
    Windows,
    Disc,
}

/// How a machine draws. Standard machines can sleep, take snapshots with
/// what's running and start from a warm template; accelerated ones get the
/// computer's graphics card through Venus and start from cold. Windows gets
/// it only when the machine is made, and then runs in test mode.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Graphics {
    #[default]
    Standard,
    Accelerated,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Preparing,
    Off,
    Starting,
    Running,
    Paused,
    Saving,
    Asleep,
    Stopping,
}

impl State {
    pub fn is_running(self) -> bool {
        matches!(
            self,
            Self::Starting | Self::Running | Self::Paused | Self::Saving | Self::Stopping
        )
    }
}

/// Who a machine belongs to. Machines an agent made stay its own, so it can
/// drive and delete them; yours need you to approve what an agent does to them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Origin {
    You,
    Agent { name: String },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Step {
    Downloading,
    Installing,
    Warming,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Preparing {
    pub step: Step,
    pub fraction: Option<f64>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub name: String,
    pub created: i64,
    pub memory: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub user: String,
    pub password: String,
}

/// How much of the computer's memory a machine takes.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Memory {
    /// What it needs, up to most of the computer's memory, giving back what
    /// it frees, the way an app does.
    #[default]
    Shared,
    /// What it needs, up to `mb`.
    Capped { mb: u32 },
    /// Exactly `mb`, set aside for it alone before it starts and never
    /// swapped out.
    Reserved { mb: u32 },
}

impl Memory {
    /// What a machine sees unless it's limited, in MB, on a computer with
    /// `total_mb`: all but an eighth of it, and at least 4 GB less.
    pub fn shared_mb(total_mb: u64) -> u32 {
        const GB: u64 = 1024;
        let kept = (total_mb / 8).max(4 * GB);
        let gigabytes = (total_mb.saturating_sub(kept) / GB).max(2);
        u32::try_from(gigabytes * GB).unwrap_or(u32::MAX)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Limits {
    pub memory: Memory,
    /// The most processor time it gets, in whole processors. It sees every
    /// processor of the computer either way.
    pub processors: Option<u32>,
}

/// What a running machine takes from the computer right now.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    /// Bytes of memory.
    pub memory: u64,
    /// Processor time, in processors: 1.5 is one and a half kept busy.
    pub processors: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Disk {
    pub used: u64,
    pub size: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Machine {
    pub id: String,
    pub name: String,
    pub kind: Kind,
    pub image: Option<String>,
    pub disc: Option<String>,
    pub state: State,
    pub origin: Origin,
    /// The command an agent is running in the machine right now.
    pub activity: Option<String>,
    pub limits: Limits,
    /// While it runs, refreshed while an app watches.
    pub usage: Option<Usage>,
    pub disk: Disk,
    pub graphics: Graphics,
    pub fresh: bool,
    /// Whether the guest agent answers, so commands and files work.
    pub ready: bool,
    pub snapshots: Vec<Snapshot>,
    pub preparing: Option<Preparing>,
    pub problem: Option<String>,
    pub account: Option<Account>,
    pub created: i64,
    /// For Windows: whether its apps open as windows on your desktop instead
    /// of inside the machine's screen.
    pub seamless: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct NewMachine {
    pub name: Option<String>,
    pub kind: Option<Kind>,
    /// For Luft: nightly, stable, or an image such as localhost/luft:45.
    pub image: Option<String>,
    /// For a disc image: the .iso to start from. For Windows: an installation
    /// disc to use instead of downloading one from Microsoft.
    pub disc: Option<String>,
    pub limits: Limits,
    pub disk_gb: Option<u32>,
    pub graphics: Option<Graphics>,
    pub fresh: bool,
    /// The agent the machine is made for, when an agent makes it.
    pub agent: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Change {
    pub name: Option<String>,
    pub limits: Option<Limits>,
    pub graphics: Option<Graphics>,
    pub fresh: Option<bool>,
    /// A new disc to start from, or an empty string to take it out.
    pub disc: Option<String>,
    pub seamless: Option<bool>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Command {
    pub argv: Vec<String>,
    /// The account to run as; the system administrator when left out.
    pub user: Option<String>,
    pub cwd: Option<String>,
    pub env: Vec<(String, String)>,
}

impl Command {
    pub fn line(&self) -> String {
        self.argv.join(" ")
    }

    /// Everything about the command and whether it gets `input`, for whoever approves it.
    pub fn detail(&self, input: bool) -> String {
        #[derive(Serialize)]
        struct Detail<'a> {
            #[serde(flatten)]
            command: &'a Command,
            input: bool,
        }
        let detail = Detail {
            command: self,
            input,
        };
        serde_json::to_string(&detail).expect("commands always serialize")
    }
}

/// An app inside a Windows machine, as its Start menu lists it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct App {
    pub id: String,
    pub name: String,
    /// The app's icon as a base64 PNG.
    pub icon: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Button {
    Left,
    Middle,
    Right,
}

/// What an agent may do to a machine that isn't its own once you approve it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Stop,
    Delete,
    /// Running a command, with `Command::detail` as what's approved.
    Run,
    /// Reading the file at a path.
    Read,
    /// Writing the file at a path, over one that's there.
    Write,
    /// Opening an app.
    Open,
    Drive,
    /// Copying the machine into one of the agent's own.
    Copy,
    Restore,
    Change,
}

impl Action {
    pub fn name(self) -> &'static str {
        match self {
            Self::Stop => "stop",
            Self::Delete => "delete",
            Self::Run => "run",
            Self::Read => "read",
            Self::Write => "write",
            Self::Open => "open",
            Self::Drive => "drive",
            Self::Copy => "copy",
            Self::Restore => "restore",
            Self::Change => "change",
        }
    }

    pub fn from_name(name: &str) -> Option<Self> {
        [
            Self::Stop,
            Self::Delete,
            Self::Run,
            Self::Read,
            Self::Write,
            Self::Open,
            Self::Drive,
            Self::Copy,
            Self::Restore,
            Self::Change,
        ]
        .into_iter()
        .find(|action| action.name() == name)
    }
}
