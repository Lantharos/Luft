mod piped;
mod report;
mod reported;

use std::path::PathBuf;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};

use crate::boot::{desktop, started, startup};
use crate::disk;
use crate::keys::{mok, others};
use crate::organization;
use piped::piped;

#[derive(Parser)]
#[command(
    name = "trustctl",
    version,
    about = "Luft's Secure Boot key, signed startup and encrypted storage"
)]
pub struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Show Secure Boot, the TPM, the signed startup and the disk
    Status,
    /// Luft's Secure Boot key
    SecureBoot {
        #[command(subcommand)]
        action: SecureBootAction,
    },
    /// The signed startup: shim and Luft's boot menu on the EFI system partition
    Startup {
        #[command(subcommand)]
        action: StartupAction,
    },
    /// The TPM's keys to the encrypted storage
    Tpm {
        #[command(subcommand)]
        action: TpmAction,
    },
    /// Manage encrypted storage, account keyslots and home images
    Encryption {
        #[command(subcommand)]
        action: EncryptionAction,
    },
    /// Luft's own partition: what's kept on it, and whose computer it is
    SystemDisk {
        #[command(subcommand)]
        action: SystemDiskAction,
    },
    /// Running an organization's own image of Luft
    Organization {
        #[command(subcommand)]
        action: OrganizationAction,
    },
    /// Check what games with anti-cheat look for in how the computer started
    AntiCheat,
    /// Catch up once per start on Luft's key, the startup files and the TPM's keys
    FollowUp,
    /// Let a start without Luft's key use the version the next start uses
    FollowUpdate,
}

#[derive(Subcommand)]
enum SecureBootAction {
    /// Ask shim to trust Luft's key at the next restart
    Enroll {
        /// Keep the request in STATE, the state folder of a system that hasn't started yet, and print only the code
        #[arg(long)]
        state: Option<PathBuf>,
    },
    /// Withdraw the request before restarting
    Cancel,
    /// Ask shim to remove the keys added from elsewhere at the next restart
    RemoveOthers,
    /// Withdraw the request to remove them
    KeepOthers,
    /// Say "yes" or "no" to whether this computer can start files signed with SIGNERS, each the SHA-256 of the certificates that signed one file
    Starts { signers: Vec<String> },
}

#[derive(Subcommand)]
enum OrganizationAction {
    /// Switch to the image a description from the organization names, checked with its keys, and trust the key its startup is signed with
    Join { description: PathBuf },
}

#[derive(Subcommand)]
enum StartupAction {
    /// Put shim and Luft's boot menu on the EFI system partition and make Luft the firmware's boot entry
    Install {
        /// The EFI system partition's mount point, when it isn't this system's own
        #[arg(long)]
        esp: Option<PathBuf>,
    },
    /// Make the version before the default after an update didn't start, and say so
    WentBack,
    /// Go back to the version before and restart, after the desktop of this one kept stopping
    GoBack,
    /// Wait until the login screen or the desktop has worked since the computer started
    Wait,
}

#[derive(Subcommand)]
enum TpmAction {
    /// Seal the storage's key to the Secure Boot settings the next start measures
    BeforeRestart,
    /// Bring the TPM's keys in line with how this computer started, once someone signed in
    AfterSignIn,
}

#[derive(Subcommand)]
enum EncryptionAction {
    #[command(hide = true)]
    PrepareStartup,
    #[command(hide = true)]
    ProtectStartup,
    #[command(hide = true)]
    ChangeLogin,
    #[command(hide = true)]
    Session,
    #[command(hide = true)]
    OpenForKiosk,
    #[command(hide = true)]
    KeepAccounts,
    #[command(hide = true)]
    ShareSpace,
    /// Reset a signed-out account with personal recovery and the new password on stdin
    ResetLogin {
        user: String,
    },
    ReplacePersonalKey {
        uid: u32,
    },
    /// Bind a new machine volume to trusted startup or authorize a changed startup
    RequireTrustedStartup {
        device: PathBuf,
        #[arg(long)]
        authorize: Option<String>,
    },
    /// Initialize the adjacent machine partition with the first user's recovery phrase
    InitializeMachine {
        partition: PathBuf,
    },
    /// Read a recovery phrase (empty to omit) and password.
    ProvisionHome {
        #[arg(long, conflicts_with = "authorize")]
        initialize: Option<PathBuf>,
        /// Leave the newly created home mounted for the installer to populate
        #[arg(long, requires = "initialize")]
        populate: bool,
        user: String,
        #[arg(long)]
        authorize: Option<String>,
    },
    /// Archive a signed-out home using another account's personal recovery phrase
    RetireHome {
        user: String,
        account: String,
        #[arg(long)]
        authorize: String,
    },
    /// Unlock the authenticated account before its desktop starts
    Login {
        user: String,
        #[arg(long)]
        authenticator: Option<String>,
    },
    /// Lock a home when the user manager and the last login have stopped
    Logout {
        uid: u32,
    },
    /// Open machine storage and a private home with one account password on stdin
    OpenSession {
        device: PathBuf,
        account: String,
    },
    /// Unmount and lock a private home after its last session ends
    CloseSession {
        account: String,
    },
    /// Open a volume using only the selected account's password slot
    OpenAccount {
        device: PathBuf,
        account: String,
        mapping: String,
    },
}

#[derive(Subcommand)]
enum SystemDiskAction {
    /// Remove what Meet Luft put on the drive to install Luft from
    Continue,
    /// Erase everything people keep on this computer at the next restart, and leave it to its next owner
    Erase,
    /// The step at startup that starts a computer without an owner as if it had just been installed
    Renew,
    /// Leave a computer that was installed for someone else to its owner from the next start
    LeaveToOwner,
}

impl Command {
    fn changes_the_system(&self) -> bool {
        !matches!(
            self,
            Command::Status
                | Command::AntiCheat
                | Command::SecureBoot {
                    action: SecureBootAction::Starts { .. }
                }
        )
    }
}

impl Cli {
    pub fn run(self) -> Result<()> {
        if self.command.changes_the_system() && !rustix::process::geteuid().is_root() {
            bail!("trustctl needs to run as root for this. Run it again with sudo.");
        }
        match self.command {
            Command::Status => {
                report::status();
                Ok(())
            }
            Command::SecureBoot { action } => secure_boot(action),
            Command::Startup { action } => startup(action),
            Command::Tpm { action } => tpm(action),
            Command::Encryption { action } => encryption(action),
            Command::SystemDisk { action } => system_disk(action),
            Command::Organization { action } => organization(action),
            Command::AntiCheat => {
                let reported = reported::anti_cheat()?;
                report::anti_cheat(&reported.readiness, &reported.other_keys);
                if !reported.readiness.ready() {
                    bail!("This computer isn't ready for games with anti-cheat yet.");
                }
                Ok(())
            }
            Command::FollowUpdate => startup::follow_update(),
            Command::FollowUp => {
                follow_up();
                Ok(())
            }
        }
    }
}

fn organization(action: OrganizationAction) -> Result<()> {
    let OrganizationAction::Join { description } = action;
    let joined = organization::join(&description)?;
    println!("This computer now gets Luft from {}.", joined.image);
    let Some(code) = joined.code else {
        println!("Restart to start it.");
        return Ok(());
    };
    println!(
        "Restart, and on the blue screen choose Enroll MOK, Continue and Yes, type {code}, then Reboot."
    );
    if joined.needs_recovery_keys {
        println!(
            "Signing in asks for recovery keys until an administrator chooses Trust this startup in Settings."
        );
    }
    Ok(())
}

fn follow_up() {
    if let Err(error) = mok::follow_up() {
        eprintln!("Couldn't follow up on adding Luft's key: {error:#}");
    }
    if let Err(error) = startup::follow_up() {
        eprintln!("Couldn't follow up on Luft's startup: {error:#}");
    }
    if let Err(error) = disk::unlock::seal::follow_up() {
        eprintln!("Couldn't seal the disk key to how this computer starts: {error:#}");
    }
    if let Err(error) = disk::unlock::generations::follow_up() {
        eprintln!(
            "Couldn't bring the TPM's disk keys in line with the installed versions: {error:#}"
        );
    }
}

fn secure_boot(action: SecureBootAction) -> Result<()> {
    match action {
        SecureBootAction::Enroll { state: None } => {
            let code = mok::request()?;
            report::enrollment_steps(&code);
            Ok(())
        }
        SecureBootAction::Enroll { state: Some(state) } => {
            println!("{}", mok::request_in(&state)?);
            Ok(())
        }
        SecureBootAction::Cancel => mok::cancel(),
        SecureBootAction::RemoveOthers => {
            let code = others::request_removal()?;
            report::removal_steps(&code);
            Ok(())
        }
        SecureBootAction::KeepOthers => others::withdraw_removal(),
        SecureBootAction::Starts { signers } => {
            println!("{}", if mok::starts(&signers) { "yes" } else { "no" });
            Ok(())
        }
    }
}

fn startup(action: StartupAction) -> Result<()> {
    match action {
        StartupAction::Install { esp } => startup::install(esp.as_deref()),
        StartupAction::WentBack => started::went_back(),
        StartupAction::GoBack => desktop::go_back(),
        StartupAction::Wait => started::wait_until_confirmed(),
    }
}

fn tpm(action: TpmAction) -> Result<()> {
    match action {
        TpmAction::BeforeRestart => disk::unlock::seal::before_restart(),
        TpmAction::AfterSignIn => disk::unlock::seal::follow_sign_in(),
    }
}

fn encryption(action: EncryptionAction) -> Result<()> {
    match action {
        EncryptionAction::PrepareStartup => disk::login::prepare_startup(),
        EncryptionAction::ProtectStartup => disk::login::boot::protect(),
        EncryptionAction::Session => disk::login::serve(),
        EncryptionAction::OpenForKiosk => disk::login::open_for_kiosk(),
        EncryptionAction::KeepAccounts => disk::login::people::keep_accounts(),
        EncryptionAction::ShareSpace => disk::home::share_space(),
        EncryptionAction::ChangeLogin => disk::login::credentials::password::serve(),
        EncryptionAction::ReplacePersonalKey { uid } => {
            let keys = piped(2)?;
            disk::login::credentials::recovery::replace(uid, &keys[0], &keys[1])
        }
        EncryptionAction::ResetLogin { user } => {
            let keys = piped(2)?;
            disk::login::credentials::password::reset(&user, &keys[0], &keys[1])
        }
        EncryptionAction::RequireTrustedStartup { device, authorize } => {
            disk::login::people::require_trusted_startup(
                &device,
                authorize.as_deref(),
                &piped(1)?[0],
            )
        }
        EncryptionAction::InitializeMachine { partition } => {
            disk::login::people::initialize_machine(&partition, &piped(1)?[0])
        }
        EncryptionAction::ProvisionHome {
            initialize,
            populate,
            user,
            authorize,
        } => {
            let prior = usize::from(authorize.is_some());
            let keys = piped(prior + 2)?;
            let id = disk::login::people::provision(
                &user,
                authorize.as_deref().map(|name| (name, &keys[0])),
                &keys[prior],
                &keys[prior + 1],
                initialize.as_deref(),
            )?;
            if populate {
                disk::login::populate(&user, &keys[prior + 1], &id)?;
            }
            println!("{id}");
            Ok(())
        }
        EncryptionAction::RetireHome {
            user,
            account,
            authorize,
        } => disk::login::people::retire(&user, &account, &authorize, &piped(1)?[0]),
        EncryptionAction::Login {
            user,
            authenticator,
        } => match authenticator {
            Some(id) => disk::login::credentials::devices::login(&user, &id),
            None => disk::login::open(&user, &piped(1)?[0]),
        },
        EncryptionAction::Logout { uid } => disk::login::close(uid),
        EncryptionAction::OpenSession { device, account } => {
            disk::home::open_session(&device, &account, &piped(1)?[0])
        }
        EncryptionAction::CloseSession { account } => disk::home::close_session(&account),
        EncryptionAction::OpenAccount {
            device,
            account,
            mapping,
        } => disk::unlock::account::open(&device, &account, &mapping, &piped(1)?[0]),
    }
}

fn system_disk(action: SystemDiskAction) -> Result<()> {
    match action {
        SystemDiskAction::Continue => tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
            .block_on(async {
                tokio::task::spawn_blocking(disk::layout::continue_at_start).await
            })?,
        SystemDiskAction::Erase => disk::unclaimed::erase(),
        SystemDiskAction::Renew => disk::unclaimed::renew(),
        SystemDiskAction::LeaveToOwner => disk::unclaimed::leave_to_owner(),
    }
}
