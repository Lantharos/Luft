use std::path::PathBuf;

use clap::{Args, Parser, Subcommand, ValueEnum};
use clap_complete::Shell;

const AFTER_HELP: &str = "\
Changes that need an administrator, or that Settings only makes after you confirm, are shown \
together in one review on the screen, and nothing changes until someone at the computer \
approves them there.

Exit codes: 0 done, 1 failed, 2 usage, 3 invalid setting or value, 4 declined in the review, \
5 not available right now, 6 only Settings can do this.";

#[derive(Parser)]
#[command(
    name = "luft",
    version,
    about = "Luft's settings, updates, logs and extensions, from the command line",
    after_help = AFTER_HELP,
    propagate_version = true
)]
pub struct Cli {
    /// Print answers as JSON, for scripts and agents
    #[arg(long, global = true)]
    pub json: bool,

    #[command(subcommand)]
    pub command: Command,
}

#[derive(Subcommand)]
pub enum Command {
    /// Manage the agent skills shipped with Luft
    Skills {
        #[command(subcommand)]
        action: crate::skills::Action,
    },
    /// Show the version of Luft, updates, Secure Boot, encryption and Developer tools
    Status,
    /// Look for, download and install updates, or go back to the previous version
    Update {
        #[command(subcommand)]
        action: Option<UpdateAction>,
    },
    /// Show the release channel, or move to stable or nightly versions
    Channel { channel: Option<Channel> },
    /// Turn Developer tools on or off, and change the switches only developers need
    Developer {
        #[command(subcommand)]
        action: Option<DeveloperAction>,
    },
    /// Read and change the settings Settings has, by the names it shows
    Settings {
        #[command(subcommand)]
        action: SettingsAction,
    },
    /// Change settings: luft set appearance.style=dark taskbar.size=large
    Set(SetArgs),
    /// Change the settings a JSON file lists, or standard input with -
    Apply {
        /// A file holding an object of setting and value, such as {"appearance.style": "dark"}
        file: PathBuf,
    },
    /// Put back what the last change through luft changed
    Undo,
    /// What was changed through luft, when and on whose behalf
    History {
        /// How many of the newest changes to show
        #[arg(long, default_value_t = 20)]
        limit: usize,
    },
    /// Show what the organization's policy decides on this computer, and which file decides it
    Policy {
        #[command(subcommand)]
        action: Option<PolicyAction>,
    },
    /// Show the organization this computer belongs to, join or leave one, or run your own
    Org {
        #[command(subcommand)]
        action: Option<OrgAction>,
    },
    /// Show the logs of a part of Luft, such as kestrel, updater or keyring
    Logs(LogsArgs),
    /// Gather what helps with a bug report into one file, with personal details taken out
    Report {
        /// Where to save the report
        #[arg(long, short)]
        output: Option<PathBuf>,
    },
    /// Make, check, try and pack extensions
    Extension {
        #[command(subcommand)]
        action: ExtensionAction,
    },
    /// Make, run and drive virtual machines
    Machines {
        #[command(subcommand)]
        action: MachinesAction,
    },
    /// Offer luft to AI agents over the Model Context Protocol, on standard input and output
    Mcp,
    /// Print the completions for a shell
    Completions { shell: Shell },
}

#[derive(Subcommand)]
pub enum UpdateAction {
    /// Look for an update and say what it brings
    Check,
    /// Download the newest update, ready to install at the next restart
    Download,
    /// Restart to install the downloaded update, once you confirm the restart on the screen
    Install,
    /// Start the previous version at the next restart
    Rollback,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Channel {
    Stable,
    Nightly,
}

#[derive(Subcommand)]
pub enum DeveloperAction {
    /// Turn Developer tools on, after the review on the screen
    On,
    /// Turn Developer tools off, after the review on the screen
    Off,
    /// Show whether Developer tools is on
    Status,
    /// List the switches only developers need
    List,
    /// Change switches only developers need, while Developer tools is on
    Set(SetArgs),
}

#[derive(Subcommand)]
pub enum PolicyAction {
    /// Check a policy file before adding it: every key Luft doesn't know and every value of the wrong kind
    Check { file: PathBuf },
}

#[derive(Subcommand)]
pub enum OrgAction {
    /// Join an organization with its enrollment file or code, as an administrator
    Join {
        /// An enrollment file, or a code such as acme.example/k7q4m2
        enrollment: String,
    },
    /// Leave the organization with a release file it signed, as an administrator
    Leave { release: PathBuf },
    /// Make a key and a folder for your organization's enrollment files
    New {
        /// Your organization's name, as computers show it
        name: String,
        /// Where computers fetch newer policy: an https address or a code such as acme.example/k7q4m2
        #[arg(long)]
        address: String,
        /// The folder to make, named after the organization when left out
        #[arg(long)]
        folder: Option<PathBuf>,
    },
    /// Sign the folder's policy.toml into enrollment.toml, or sign a release file
    Sign {
        /// Sign a release for a computer, by the id `luft org` shows on it, or "all"
        #[arg(long)]
        release: Option<String>,
        #[arg(long, default_value = ".")]
        folder: PathBuf,
    },
    /// Make a new key for the folder and sign its policy with it and the old one, so computers move to it
    Rotate {
        #[arg(long, default_value = ".")]
        folder: PathBuf,
    },
    /// Put the folder's enrollment.toml on a USB stick, for Setup or Settings to find
    Stick {
        /// The stick's folder, such as /run/media/you/STICK; the only stick plugged in when left out
        drive: Option<PathBuf>,
        #[arg(long, default_value = ".")]
        folder: PathBuf,
    },
}

#[derive(Subcommand)]
pub enum SettingsAction {
    /// List the settings, with their current values
    List {
        /// Only the settings on this page of Settings, such as appearance or appearance/taskbar
        #[arg(long)]
        page: Option<String>,
    },
    /// Show the current value of settings
    Get {
        #[arg(required = true)]
        settings: Vec<String>,
    },
    /// Change settings, as luft set does
    Set(SetArgs),
    /// Everything about settings: name, page, kind of value, what it takes and whether changing it needs a review
    Describe { settings: Vec<String> },
}

#[derive(Args)]
pub struct SetArgs {
    /// SETTING=VALUE, by the setting's id or its name in Settings
    #[arg(required = true, value_name = "SETTING=VALUE")]
    pub changes: Vec<String>,
}

#[derive(Args)]
pub struct LogsArgs {
    /// The part of Luft
    #[arg(value_enum)]
    pub part: crate::logs::Part,
    /// Only what was logged since then, such as "10 min ago" or "today"
    #[arg(long)]
    pub since: Option<String>,
    /// How many of the newest lines to show
    #[arg(long, short = 'n', default_value_t = 200)]
    pub lines: u32,
    /// Keep showing new lines as they come
    #[arg(long, short)]
    pub follow: bool,
}

#[derive(Subcommand)]
pub enum ExtensionAction {
    /// Make a new extension in a folder named after its id
    New {
        /// The extension's id, such as com.example.Weather
        id: String,
        /// The folder to make it in
        #[arg(long, default_value = ".")]
        directory: PathBuf,
    },
    /// Check an extension's manifest and files the way Luft reads them
    Check {
        #[arg(default_value = ".")]
        directory: PathBuf,
    },
    /// Load an extension again after changing it
    Reload { id: String },
    /// Show what an extension and Roof logged about it
    Logs {
        id: String,
        #[arg(long, short)]
        follow: bool,
    },
    /// Pack an extension the way the store takes it
    Pack {
        #[arg(default_value = ".")]
        directory: PathBuf,
        /// The folder to put the package in
        #[arg(long, default_value = ".")]
        output: PathBuf,
    },
    /// Try an extension in Luft: opens Settings, which asks you to approve it
    RunInLuft {
        #[arg(default_value = ".")]
        directory: PathBuf,
    },
}

#[derive(Clone, Copy, ValueEnum)]
pub enum MachineKind {
    Luft,
    Windows,
    Disc,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum MouseButton {
    Left,
    Middle,
    Right,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Switch {
    On,
    Off,
}

#[derive(Subcommand)]
pub enum MachinesAction {
    /// List the machines, yours and those agents made
    List,
    /// Make a machine; a Luft one from an image starts in seconds once its image was used before
    Create {
        #[arg(long)]
        name: Option<String>,
        #[arg(long, value_enum, default_value = "luft")]
        kind: MachineKind,
        /// For Luft: nightly, stable or an image such as localhost/luft:45
        #[arg(long)]
        image: Option<String>,
        /// The .iso a disc machine starts from, or a Windows disc to install
        /// instead of downloading one
        #[arg(long)]
        disc: Option<PathBuf>,
        /// The most memory it takes, in MB; it shares the computer's like an app when left out
        #[arg(long)]
        memory: Option<u32>,
        /// Set that memory aside for it alone before it starts
        #[arg(long, requires = "memory")]
        reserve: bool,
        /// The most processor time it gets, in processors; it sees all of them either way
        #[arg(long)]
        processors: Option<u32>,
        /// Drive size in GB, for Windows and disc machines
        #[arg(long)]
        disk: Option<u32>,
        /// Use the computer's graphics card; such machines can't sleep or start from a template
        #[arg(long)]
        accelerated: bool,
        /// Throw away what changed each time it stops
        #[arg(long)]
        fresh: bool,
        /// Start it once it's ready, and wait until its guest agent answers
        #[arg(long)]
        start: bool,
        /// The name of the agent the machine is made for; the program running luft when left out
        #[arg(long)]
        agent: Option<String>,
    },
    /// Start a machine, waking it if it sleeps
    Start {
        machine: String,
        /// Wait until its guest agent answers
        #[arg(long)]
        wait_ready: bool,
    },
    /// Shut a machine down, or switch it off at once, even while it sleeps, with --force
    Stop {
        machine: String,
        #[arg(long)]
        force: bool,
    },
    Restart {
        machine: String,
    },
    Pause {
        machine: String,
    },
    Resume {
        machine: String,
    },
    /// Keep what's running on the disk and stop; starting wakes it where it was
    Sleep {
        machine: String,
    },
    /// Keep the machine as it is now, with what's running when it runs
    Snapshot {
        machine: String,
        name: Option<String>,
    },
    /// Put a machine back to a snapshot, by its id or name
    Restore {
        machine: String,
        snapshot: String,
    },
    /// Copy a machine into a new one
    Fork {
        machine: String,
        name: Option<String>,
    },
    Delete {
        machine: String,
    },
    /// Run a command in a machine through its guest agent, with its exit code as luft's
    Exec {
        machine: String,
        /// The account to run as; the system administrator when left out
        #[arg(long)]
        user: Option<String>,
        #[arg(long)]
        cwd: Option<String>,
        /// NAME=VALUE for the command's environment
        #[arg(long = "env", value_name = "NAME=VALUE")]
        env: Vec<String>,
        #[arg(required = true, last = true)]
        command: Vec<String>,
    },
    /// Copy a file into or out of a machine: MACHINE:PATH on one side
    Cp {
        from: String,
        to: String,
    },
    /// Save a picture of a machine's screen as a PNG
    Screenshot {
        machine: String,
        #[arg(long, short)]
        output: PathBuf,
    },
    /// Type text on a machine's keyboard
    Type {
        machine: String,
        text: String,
    },
    /// Press keys together, such as: luft machines key m ctrl alt t
    Key {
        machine: String,
        #[arg(required = true)]
        keys: Vec<String>,
    },
    /// Click at a point of a machine's screen, in pixels from its top left
    Click {
        machine: String,
        x: u32,
        y: u32,
        #[arg(long, value_enum, default_value = "left")]
        button: MouseButton,
    },
    /// Move the pointer to a point of a machine's screen
    Move {
        machine: String,
        x: u32,
        y: u32,
    },
    /// Wait until a machine's guest agent answers
    WaitReady {
        machine: String,
    },
    /// List the apps installed in a Windows machine
    Apps {
        machine: String,
    },
    /// Open an app in a Windows machine
    Launch {
        machine: String,
        app: String,
    },
    /// Show a Windows machine's apps as windows of the desktop, listed in Start
    Seamless {
        machine: String,
        switch: Switch,
    },
    /// Limit a machine's memory and processors; with no options it shares the computer's like an app
    Limit {
        machine: String,
        /// The most memory it takes, in MB
        #[arg(long)]
        memory: Option<u32>,
        /// Set that memory aside for it alone before it starts
        #[arg(long, requires = "memory")]
        reserve: bool,
        /// The most processor time it gets, in processors
        #[arg(long)]
        processors: Option<u32>,
    },
    /// Say what you're doing in a machine, as its owner sees it in Terrarium
    Activity {
        machine: String,
        text: String,
    },
}
