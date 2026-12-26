mod ask;
mod report;
mod reported;

use std::path::PathBuf;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};

use crate::boot::{desktop, started, startup};
use crate::disk;
use crate::keys::{mok, others};
use crate::organization;
use crate::service::actions;
use crate::system::secrets::secret::Secret;

#[derive(Parser)]
#[command(
    name = "trustctl",
    version,
    about = "Luft's Secure Boot key, signed startup, TPM disk unlock and device encryption"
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
    /// Unlocking the disk with the TPM
    Tpm {
        #[command(subcommand)]
        action: TpmAction,
    },
    /// The disk's recovery key
    RecoveryKey {
        #[command(subcommand)]
        action: RecoveryAction,
    },
    /// Manage encrypted disks, account keyslots and home images
    Encryption {
        #[command(subcommand)]
        action: EncryptionAction,
    },
    /// Luft's own partition: its size and where it sits on the drive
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
    /// Catch up once per start on Luft's key, the startup files and the TPM's disk key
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
    /// Let the TPM unlock the disk, optionally with a PIN
    Enroll {
        #[arg(long)]
        pin: bool,
    },
    Remove,
    /// Seal the disk key to the Secure Boot settings the next start measures
    BeforeRestart,
    /// Bring the TPM's keys in line with how this computer started, once someone signed in
    AfterSignIn,
}

#[derive(Subcommand)]
enum RecoveryAction {
    Show,
    Replace,
    /// Check that the recovery key still opens the disk, with the copy this computer keeps or one typed in
    Check,
}

#[derive(Subcommand)]
enum EncryptionAction {
    #[command(hide = true)]
    PrepareStartup,
    #[command(hide = true)]
    ProtectStartup,
    #[command(hide = true)]
    VerifyRelocation {
        partition: PathBuf,
        uuid: String,
    },
    /// Keep the recovery keys on stdin for the start that upgrades this computer
    #[command(hide = true)]
    KeepUpgradeKeys {
        #[arg(value_parser = clap::value_parser!(u8).range(1..=2))]
        count: u8,
    },
    #[command(hide = true)]
    UpgradeKeys,
    #[command(hide = true)]
    ForgetUpgradeKeys,
    /// Shrink the verified offline system before relocating its encrypted blocks
    PrepareRelocation {
        partition: PathBuf,
        uuid: String,
        #[arg(long)]
        space_mib: u64,
        #[arg(long)]
        deployment_sha256: Option<String>,
        #[arg(long, requires = "deployment_sha256")]
        encrypt: bool,
    },
    #[command(hide = true)]
    ReleaseDeployment {
        partition: PathBuf,
        digest: String,
    },
    #[command(hide = true)]
    ConvertMachine {
        uuid: String,
        #[arg(long)]
        resume: bool,
    },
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
    #[command(hide = true)]
    ImportAccounts {
        #[arg(required = true)]
        users: Vec<String>,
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
        #[arg(long, conflicts_with_all = ["import", "authorize"])]
        initialize: Option<PathBuf>,
        /// Leave the newly created home mounted for the installer to populate
        #[arg(long, requires = "initialize")]
        populate: bool,
        user: String,
        /// Import offline without a password. The first import also needs the previous disk key first
        #[arg(long)]
        import: bool,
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
    /// Encrypt an empty partition with the recovery key and passphrase given on stdin, one per line, and open it
    Format {
        partition: PathBuf,
    },
    /// Encrypt an empty partition for a computer that waits for its owner, with a temporary key the partition carries itself, and open it
    FormatUnclaimed {
        partition: PathBuf,
    },
    /// Let the TPM unlock the partition once Luft is installed, with the recovery key on stdin, keeping trustd's state in STATE
    Seal {
        partition: PathBuf,
        #[arg(long)]
        state: PathBuf,
    },
}

#[derive(Subcommand)]
enum SystemDiskAction {
    /// Carry on changing Luft's partition, and take on what Meet Luft asked for
    Continue,
    /// The step at startup that opens the other half of an encrypted system disk while Luft moves it
    OpenHalves,
    /// The step at startup that starts encrypting Luft's partition once Settings asked for it, and opens it while it's being encrypted
    StartEncrypting,
    /// The step at startup that copies Luft onto the drive Disks asked it to move to, before the system uses its files
    Move,
    /// The step at startup that opens a partition that still carries its temporary key
    OpenUnclaimed,
    /// Erase this computer at the next restart, with what it starts with afterwards prepared in luft-next-start/erase
    Erase,
    /// The step at startup that erases this computer once Settings asked for it
    EraseNow,
}

impl Command {
    fn changes_the_system(&self) -> bool {
        !matches!(self, Command::Status | Command::AntiCheat)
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
            Command::Tpm { action } => tpm_unlock(action),
            Command::RecoveryKey { action } => recovery_key(action),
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
    if !joined.tpm_linked {
        println!("The disk asks for its recovery key or passphrase once on the first start.");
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
    if let Err(error) = disk::unlock::keys::note_older_kind() {
        eprintln!("Couldn't tell what kind of recovery key this computer keeps: {error:#}");
    }
    if let Err(error) = disk::unclaimed::seal_when_possible() {
        eprintln!("Couldn't seal the disk's temporary key to the TPM: {error:#}");
    }
    if let Err(error) = disk::unclaimed::follow_up() {
        eprintln!("Couldn't forget the recovery key of a finished takeover: {error:#}");
    }
    if let Err(error) = disk::unlock::luks::ensure_flags() {
        eprintln!("Couldn't update the encrypted disk's flags: {error:#}");
    }
    if let Err(error) = disk::unlock::seal::follow_up() {
        eprintln!("Couldn't seal the disk key to how this computer starts: {error:#}");
    }
    if let Err(error) = disk::unlock::generations::follow_up() {
        eprintln!(
            "Couldn't bring the TPM's disk keys in line with the installed versions: {error:#}"
        );
    }
    if let Err(error) = disk::unlock::without_key::follow_up() {
        eprintln!("Couldn't seal the disk key to the start without Luft's key: {error:#}");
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

fn tpm_unlock(action: TpmAction) -> Result<()> {
    match action {
        TpmAction::Enroll { pin } => {
            let unlock = ask::unlock_key()?;
            let pin = if pin {
                ask::new_pin()?
            } else {
                Secret::default()
            };
            if let Some(created) = actions::set_up_tpm_unlock(&unlock, &pin)? {
                report::recovery_key(&created);
            }
            println!("The TPM now unlocks the disk at startup.");
            Ok(())
        }
        TpmAction::Remove => actions::remove_tpm_unlock(&ask::unlock_key()?),
        TpmAction::BeforeRestart => disk::unlock::seal::before_restart(),
        TpmAction::AfterSignIn => disk::unlock::seal::follow_sign_in(),
    }
}

fn check_recovery_key() -> Result<()> {
    if !actions::recovery_key_works(&ask::recovery_key()?)? {
        bail!("That recovery key doesn't open the disk anymore. Make a new one.");
    }
    println!("The recovery key opens the disk.");
    Ok(())
}

fn recovery_key(action: RecoveryAction) -> Result<()> {
    let key = match action {
        RecoveryAction::Show => actions::show_recovery_key()?,
        RecoveryAction::Replace => actions::replace_recovery_key(&ask::unlock_key()?)?,
        RecoveryAction::Check => return check_recovery_key(),
    };
    report::recovery_key(&key);
    Ok(())
}

fn encryption(action: EncryptionAction) -> Result<()> {
    match action {
        EncryptionAction::VerifyRelocation { partition, uuid } => {
            disk::login::upgrade::transition::verify(&partition, &uuid, &ask::piped(1)?[0])
        }
        EncryptionAction::KeepUpgradeKeys { count } => {
            disk::login::upgrade::keep_keys(&ask::piped(count.into())?)
        }
        EncryptionAction::UpgradeKeys => disk::login::upgrade::print_keys(),
        EncryptionAction::ForgetUpgradeKeys => disk::login::upgrade::forget_keys(),
        EncryptionAction::PrepareRelocation {
            partition,
            uuid,
            space_mib,
            deployment_sha256,
            encrypt,
        } => disk::login::upgrade::transition::prepare(
            &partition,
            &uuid,
            space_mib,
            deployment_sha256.as_deref(),
            encrypt,
            &ask::piped(1)?[0],
        ),
        EncryptionAction::ReleaseDeployment { partition, digest } => {
            disk::login::upgrade::transition::release(&partition, &digest, &ask::piped(1)?[0])
        }
        EncryptionAction::ConvertMachine { uuid, resume } => {
            disk::login::upgrade::transition::rotate(&uuid, resume, &ask::piped(1)?[0])
        }
        EncryptionAction::PrepareStartup => disk::login::prepare_startup(),
        EncryptionAction::ProtectStartup => disk::login::boot::protect(),
        EncryptionAction::Session => disk::login::serve(),
        EncryptionAction::OpenForKiosk => disk::login::open_for_kiosk(),
        EncryptionAction::KeepAccounts => disk::login::people::keep_accounts(),
        EncryptionAction::ShareSpace => disk::home::share_space(),
        EncryptionAction::ChangeLogin => disk::login::credentials::password::serve(),
        EncryptionAction::ImportAccounts { users } => {
            let phrases = ask::piped(users.len() + 1)?;
            disk::login::upgrade::import_accounts(&users, &phrases)
        }
        EncryptionAction::ReplacePersonalKey { uid } => {
            let keys = ask::piped(2)?;
            disk::login::credentials::recovery::replace(uid, &keys[0], &keys[1])
        }
        EncryptionAction::ResetLogin { user } => {
            let keys = ask::piped(2)?;
            disk::login::credentials::password::reset(&user, &keys[0], &keys[1])
        }
        EncryptionAction::RequireTrustedStartup { device, authorize } => {
            disk::login::people::require_trusted_startup(
                &device,
                authorize.as_deref(),
                &ask::piped(1)?[0],
            )
        }
        EncryptionAction::InitializeMachine { partition } => {
            disk::login::people::initialize_machine(&partition, &ask::piped(1)?[0])
        }
        EncryptionAction::ProvisionHome {
            initialize,
            populate,
            user,
            import,
            authorize,
        } => {
            let prior = usize::from(import || authorize.is_some());
            let keys = ask::piped(prior + 1 + usize::from(!import))?;
            let id = disk::login::people::provision(
                &user,
                authorize.as_deref().map(|name| (name, &keys[0])),
                (import && authorize.is_none()).then_some(&keys[0]),
                &keys[prior],
                keys.get(prior + 1),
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
        } => disk::login::people::retire(&user, &account, &authorize, &ask::piped(1)?[0]),
        EncryptionAction::Login {
            user,
            authenticator,
        } => match authenticator {
            Some(id) => disk::login::credentials::devices::login(&user, &id),
            None => disk::login::open(&user, &ask::piped(1)?[0]),
        },
        EncryptionAction::Logout { uid } => disk::login::close(uid),
        EncryptionAction::OpenSession { device, account } => {
            disk::home::open_session(&device, &account, &ask::piped(1)?[0])
        }
        EncryptionAction::CloseSession { account } => disk::home::close_session(&account),
        EncryptionAction::OpenAccount {
            device,
            account,
            mapping,
        } => disk::unlock::account::open(&device, &account, &mapping, &ask::piped(1)?[0]),
        EncryptionAction::Format { partition } => {
            let given = ask::piped(2)?;
            let opened = disk::encryption::format(&partition, &given[0], &given[1])?;
            println!("{}", opened.display());
            Ok(())
        }
        EncryptionAction::FormatUnclaimed { partition } => {
            println!("{}", disk::unclaimed::format(&partition)?.display());
            Ok(())
        }
        EncryptionAction::Seal { partition, state } => {
            disk::encryption::seal(&partition, &ask::piped(1)?[0], &state)
        }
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
        SystemDiskAction::OpenHalves => disk::layout::open_in_initrd(),
        SystemDiskAction::StartEncrypting => disk::encrypting::open_in_initrd(),
        SystemDiskAction::Move => disk::moving::copy_at_start(),
        SystemDiskAction::OpenUnclaimed => disk::unclaimed::open_in_initrd(),
        SystemDiskAction::Erase => disk::erasing::request(),
        SystemDiskAction::EraseNow => disk::erasing::erase_at_start(),
    }
}
