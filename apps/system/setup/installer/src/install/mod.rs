pub mod configure;
mod copy;
pub mod drive;
mod newest;
mod replace;
mod startup;
pub mod windows;

use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::{Condvar, Mutex};

use anyhow::{Context, Result};
use luft_installer_contract::Regional;
use luft_meet::Handoff;
use luft_meet::sealed::Code;
use luft_organization::Enrollment;

pub use configure::account::Account;

use crate::config::Image;
use configure::deployment::Deployment;
use configure::{handoff, networks, organization, trust};
use drive::encryption::Protection;
use drive::partition;
use drive::plan::Plan;
use drive::target::Mounted;
use luft_i18n::t;
use replace::Kept;
use windows::Windows;

use crate::survey::linux;
use crate::system::wait;

use crate::L10N;
use crate::meet::{self, start, unpack};
use crate::phase;

const PREPARED: f64 = 0.04;
const COPIED: f64 = 0.96;
const COPIED_BEFORE_UNPACKING: f64 = 0.8;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Stage {
    Idle,
    Preparing,
    Copying,
    Waiting,
    Configuring,
    Finished,
    Failed,
}

impl Stage {
    pub fn name(self) -> &'static str {
        match self {
            Self::Idle => "idle",
            Self::Preparing => "preparing",
            Self::Copying => "copying",
            Self::Waiting => "waiting",
            Self::Configuring => "configuring",
            Self::Finished => "finished",
            Self::Failed => "failed",
        }
    }
}

#[derive(Clone)]
pub struct Status {
    pub stage: Stage,
    pub progress: f64,
    pub error: String,
    pub secure_boot_code: String,
}

impl Status {
    pub fn idle() -> Self {
        Self::at(Stage::Idle, 0.0)
    }

    fn at(stage: Stage, progress: f64) -> Self {
        Self {
            stage,
            progress,
            error: String::new(),
            secure_boot_code: String::new(),
        }
    }
}

#[derive(Default)]
struct Inputs {
    private_home: bool,
    /// Whether the account is one from the system being replaced, which only takes a password.
    keeps_account: bool,
    recovery_required: bool,
    regional: Option<Regional>,
    account: Option<Account>,
}

#[derive(Default)]
pub struct Answers {
    inputs: Mutex<Inputs>,
    given: Condvar,
}

impl Answers {
    pub fn set_regional(&self, regional: Regional) {
        self.inputs.lock().expect("answers lock").regional = Some(regional);
        self.given.notify_all();
    }

    pub fn begin(&self, private_home: bool, keeps_account: bool, recovery_required: bool) {
        let mut inputs = self.inputs.lock().expect("answers lock");
        inputs.account = None;
        inputs.private_home = private_home;
        inputs.keeps_account = keeps_account;
        inputs.recovery_required = recovery_required;
    }

    pub fn set_account(&self, account: Account) -> Result<()> {
        let mut inputs = self.inputs.lock().expect("answers lock");
        if inputs.keeps_account {
            account.check_password()?;
        } else {
            account.check()?;
        }
        anyhow::ensure!(
            !inputs.recovery_required || !account.recovery_key.is_empty(),
            t!(L10N, "installer-managed-recovery")
        );
        if !account.recovery_key.is_empty() {
            let words: Vec<_> = account
                .recovery_key
                .split(' ')
                .take(luft_recovery_key::WORDS + 1)
                .collect();
            anyhow::ensure!(
                inputs.private_home
                    && words
                        .as_slice()
                        .try_into()
                        .is_ok_and(luft_recovery_key::checks),
                t!(L10N, "installer-recovery-key-invalid")
            );
        }
        if inputs.private_home {
            let password = account.password.as_str();
            anyhow::ensure!(
                password.len() < 512
                    && password.chars().count() >= 8
                    && !password.contains(['\r', '\0'])
                    && !matches!(
                        luft_recovery_key::read(password.as_bytes()),
                        luft_recovery_key::Reading::Key(_)
                    ),
                t!(L10N, "installer-private-password")
            );
        }
        inputs.account = Some(account);
        self.given.notify_all();
        Ok(())
    }

    fn wait(&self, account_needed: bool) -> (Regional, Option<Account>) {
        let mut inputs = self.inputs.lock().expect("answers lock");
        loop {
            if let Some(regional) = &inputs.regional
                && (inputs.account.is_some() || !account_needed)
            {
                let regional = regional.clone();
                return (regional, inputs.account.take());
            }
            inputs = self.given.wait(inputs).expect("answers lock");
        }
    }
}

pub enum Destination {
    Partitions(Plan),
    Replace(Box<linux::Plan>),
}

pub struct Job<'a> {
    pub image: &'a Image,
    pub destination: Destination,
    pub target: &'a Path,
    pub answers: &'a Answers,
    pub windows: Vec<Windows>,
    pub meet: Option<Handoff>,
    pub protection: Option<Protection>,
    pub box_code: Option<Code>,
    pub organization: Option<Enrollment>,
    /// Set once what the computer started before is being erased.
    pub erased: &'a AtomicBool,
}

fn unpack_box(
    (guid, code): (&str, &Code),
    deployment: &Deployment,
    account: &Account,
    at: &Path,
    progress: &dyn Fn(f64),
) -> Result<()> {
    let mounted = meet::Mounted::mount(guid, at)?;
    unpack::unpack(deployment, account, &mut mounted.open(code)?, progress)
}

/// Installs, and says whether it worked.
pub fn run(job: Job, report: impl Fn(Status)) -> bool {
    let installed = install(&job, &report);
    if let Err(error) = &installed {
        eprintln!("Installing failed: {error:#}");
        report(Status {
            stage: Stage::Failed,
            progress: 0.0,
            error: format!("{error:#}"),
            secure_boot_code: String::new(),
        });
    }
    installed.is_ok()
}

fn prepare(job: &Job) -> Result<(Mounted, Option<Kept>)> {
    match &job.destination {
        Destination::Partitions(plan) => {
            let temporary = matches!(job.protection, Some(Protection::Temporary));
            let layout = match &job.protection {
                None => drive::layout::separate(&plan.parts)?,
                Some(Protection::Temporary) => plan.parts.clone(),
                Some(Protection::Owner(_)) => {
                    anyhow::bail!(t!(L10N, "installer-encryption-failed"))
                }
            };
            let parts = wait(partition::apply(plan, &layout, temporary, job.erased))?;
            let skipped: Vec<&str> = job
                .meet
                .iter()
                .flat_map(Handoff::partitions)
                .map(|(_, partition)| partition)
                .collect();
            Ok((
                Mounted::assemble(job.target, &plan.device, &parts, &skipped, temporary)?,
                None,
            ))
        }
        Destination::Replace(plan) => {
            let (mounted, kept) =
                replace::prepare(plan, job.target, job.protection.as_ref(), job.erased)?;
            Ok((mounted, Some(kept)))
        }
    }
}

fn first_account(
    job: &Job,
    kept: &mut Option<Kept>,
    account: Option<Account>,
    deployment: &mut Deployment,
    mounted: &Mounted,
    unpacked: impl Fn(f64),
) -> Result<String> {
    match (kept, account) {
        (Some(kept), account) => {
            kept.configure(
                deployment,
                account.as_ref().map(|account| account.password.as_str()),
            )?;
            Ok(kept.owner().to_owned())
        }
        (None, Some(account)) => {
            let state = mounted
                .state
                .as_deref()
                .with_context(|| t!(L10N, "installer-no-data"))?;
            deployment.create_private(mounted.root(), state, &account)?;
            for windows in &job.windows {
                if let Err(error) = windows.bring_bluetooth(deployment) {
                    eprintln!("Bluetooth devices from Windows weren't brought over: {error:#}");
                }
            }
            let moving_box = job
                .meet
                .as_ref()
                .and_then(Handoff::moving_box)
                .zip(job.box_code.as_ref());
            if let Some(sealed) = moving_box
                && let Err(error) = unpack_box(
                    sealed,
                    deployment,
                    &account,
                    &job.target.with_extension("box"),
                    &unpacked,
                )
            {
                eprintln!("The moving box wasn't unpacked: {error:#}");
            }
            Ok(account.name)
        }
        (None, None) => anyhow::bail!(t!(L10N, "installer-account-missing")),
    }
}

fn install(job: &Job, report: &impl Fn(Status)) -> Result<()> {
    report(Status::at(Stage::Preparing, 0.0));
    for windows in &job.windows {
        windows.change();
    }
    let (mounted, mut kept) = prepare(job)?;
    let moving_box = job
        .meet
        .as_ref()
        .and_then(Handoff::moving_box)
        .zip(job.box_code.as_ref());
    let copied = if moving_box.is_some() {
        COPIED_BEFORE_UNPACKING
    } else {
        COPIED
    };
    report(Status::at(Stage::Copying, PREPARED));
    let hidden = match &job.destination {
        Destination::Partitions(plan) => start::Hidden::while_copying(job.meet.as_ref(), plan)?,
        Destination::Replace(_) => None,
    };
    copy::run(job.image, &mounted, |done| {
        report(Status::at(
            Stage::Copying,
            PREPARED + (copied - PREPARED) * done,
        ))
    })
    .with_context(|| t!(L10N, "installer-copy-failed"))?;
    drop(hidden);
    startup::place(&mounted, &job.target.with_extension("esp"))?;
    report(Status::at(Stage::Waiting, copied));
    let for_someone_else = matches!(job.protection, Some(Protection::Temporary));
    let (regional, account) = job
        .answers
        .wait(!for_someone_else && kept.as_ref().is_none_or(Kept::needs_password));
    report(Status::at(Stage::Configuring, copied));
    let mut deployment = Deployment::mount(mounted.root(), &job.target.with_extension("system"))?;
    if let (Some(encryption), Some(opened)) = (
        job.protection.as_ref().and_then(Protection::of_owner),
        mounted.encrypted(),
    ) {
        trust::seal(&deployment, encryption, opened)?;
    }
    configure::regional::apply(&regional, &deployment)?;
    if let Some(enrollment) = &job.organization {
        organization::join(&deployment, enrollment)?;
    }
    if let Some(meet) = &job.meet {
        trust::remember_meet(&deployment, meet)?;
    }
    if for_someone_else {
        handoff::wait_for_owner(&deployment, phase::WITH_INSTALLER)?;
    } else {
        let user = first_account(job, &mut kept, account, &mut deployment, &mounted, |done| {
            report(Status::at(
                Stage::Configuring,
                copied + (COPIED - copied) * done,
            ))
        })?;
        if let Err(error) = networks::keep_for_everyone(&deployment) {
            eprintln!("The Wi-Fi networks joined here weren't brought over: {error:#}");
        }
        if mounted.state.is_some() {
            handoff::first_boot(&deployment, &user)?;
        } else {
            handoff::prepare(&deployment, &user)?;
        }
    }
    let secure_boot_code = trust::ask_shim_to_trust_luft(&deployment)?;
    deployment.finish()?;
    if let Some(kept) = kept {
        kept.finish()?;
    }
    mounted.finish();
    report(Status {
        secure_boot_code,
        ..Status::at(Stage::Finished, 1.0)
    });
    Ok(())
}
