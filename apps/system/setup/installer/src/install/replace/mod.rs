mod accounts;
mod carry;
mod disks;
mod packages;
mod record;

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use anyhow::{Context, Result, bail};
use luft_i18n::t;

use super::configure::deployment::Deployment;
use super::drive::encryption::{self, Protection};
use super::drive::layout::Role;
use super::drive::target::Mounted;
use crate::L10N;
use crate::survey::linux::old::{self, OldSystem};
use crate::survey::linux::{LUFT_SUBVOLUME, Part, Plan};
use crate::system::command::Tool;
use crate::system::measure::Measuring;
use crate::system::mount::{self, Mounted as Opened};

const OLD_SYSTEM: &str = "old-system";
const LIVE_HOST: &str = "/run/luft/host";

pub struct Kept {
    pub old: OldSystem,
    plan: Plan,
    measuring: Option<Measuring>,
    top: Option<Opened>,
    startups: Vec<String>,
    old_name: Option<String>,
}

fn writable(part: &Part) -> Result<()> {
    for point in part
        .mount_points
        .iter()
        .filter(|point| point.starts_with(LIVE_HOST))
    {
        Tool::new("mount")
            .args(["-o", "remount,rw"])
            .arg(point)
            .run()?;
    }
    Ok(())
}

fn uuid_of(part: &Part) -> Result<String> {
    Ok(Tool::new("blkid")
        .args(["--output", "value", "--match-tag", "UUID"])
        .arg(&part.device)
        .output()?
        .trim()
        .to_owned())
}

fn startups(plan: &Plan, at: &Path) -> Result<Vec<String>> {
    let esp = Opened::new(&plan.esp.device, "ro", at)?;
    Ok(record::startups_on(esp.path()))
}

fn startup_partition(plan: &Plan, erased: &AtomicBool) -> Result<()> {
    match &plan.boot {
        Some(boot) => {
            erased.store(true, Ordering::Relaxed);
            disks::format(boot, Role::Xbootldr)
        }
        None => Ok(()),
    }
}

pub fn prepare(
    plan: &Plan,
    target: &Path,
    protection: Option<&Protection>,
    erased: &AtomicBool,
) -> Result<(Mounted, Kept)> {
    writable(&plan.root)?;
    writable(&plan.home.part)?;
    let startups = startups(plan, &target.with_extension("esp"))?;
    let esp = plan.esp.device.clone();
    if let Some(subvolume) = &plan.subvolume {
        if protection.is_some() {
            bail!(t!(L10N, "installer-encryption-keeps-old"));
        }
        let top = Opened::new(
            &plan.root.device,
            mount::top_level(&plan.root.fs_type),
            &target.with_extension("top"),
        )?;
        let old = old::read(&top.path().join(subvolume));
        let measuring = Measuring::start(&top.path().join(subvolume))?;
        let old_name = disks::free_name(top.path(), OLD_SYSTEM);
        disks::new_subvolume(top.path())?;
        startup_partition(plan, erased)?;
        disks::mark_root(&plan.root)?;
        let mounted = Mounted::open(
            &plan.root.device,
            &format!("subvol={}", LUFT_SUBVOLUME),
            target,
            &plan.root.uuid,
            esp,
        )?;
        return Ok((
            mounted,
            Kept {
                old,
                plan: plan.clone(),
                measuring: Some(measuring),
                top: Some(top),
                startups,
                old_name: Some(old_name),
            },
        ));
    }
    let old = {
        let opened = Opened::new(
            &plan.root.device,
            mount::looking_into(&plan.root.fs_type),
            &target.with_extension("old"),
        )?;
        old::read(opened.path())
    };
    startup_partition(plan, erased)?;
    erased.store(true, Ordering::Relaxed);
    let mounted = match protection {
        Some(protection) => {
            disks::erase(&plan.root, Role::Root)?;
            Mounted::open_encrypted(
                encryption::open(protection, &plan.root.device)?,
                target,
                esp,
            )?
        }
        None => {
            disks::format(&plan.root, Role::Root)?;
            let uuid = uuid_of(&plan.root)?;
            Mounted::open(&plan.root.device, "", target, &uuid, esp)?
        }
    };
    Ok((
        mounted,
        Kept {
            old,
            plan: plan.clone(),
            measuring: None,
            top: None,
            startups,
            old_name: None,
        },
    ))
}

impl Kept {
    pub fn owner(&self) -> &str {
        self.old.owner().map_or("", |account| account.name.as_str())
    }

    pub fn needs_password(&self) -> bool {
        self.old
            .owner()
            .is_some_and(|account| account.hash.is_none())
    }

    fn home_line(&self) -> String {
        let home = &self.plan.home;
        let pass = if home.part.fs_type == "btrfs" { 0 } else { 2 };
        format!(
            "UUID={} /var/home {} {} 0 {pass}\n",
            home.part.uuid, home.entry.vfs_type, home.entry.options
        )
    }

    fn relabel_home(&self, deployment: &Deployment) -> Result<()> {
        let home = &self.plan.home;
        let options = home
            .subvolume
            .as_ref()
            .map_or_else(String::new, |subvolume| format!("subvol={subvolume}"));
        let at = deployment.var("home");
        let opened = Opened::new(&home.part.device, &options, &at)?;
        deployment
            .relabel_kept(&[opened.path().to_owned()])
            .with_context(|| t!(L10N, "installer-relabel-failed"))
    }

    fn record(&mut self) -> record::OldSystem {
        let subvolume = self.old_name.clone();
        record::OldSystem {
            name: self.old.release.name.clone(),
            size: self.measuring.take().and_then(Measuring::size).unwrap_or(0),
            subvolume,
            partitions: Vec::new(),
            startups: self.startups.clone(),
        }
    }

    pub fn configure(&mut self, deployment: &Deployment, password: Option<&str>) -> Result<()> {
        accounts::carry(deployment, &self.old.accounts, password)?;
        carry::settings(deployment, &self.old)?;
        carry::mounts(deployment, self.home_line(), &self.plan.drives)?;
        self.relabel_home(deployment)?;
        if let Err(error) = packages::request(deployment, &self.old) {
            eprintln!("Carrying the packages of the system Luft replaced over: {error:#}");
        }
        let record = self.record();
        record::write_record(deployment, &record)
    }

    pub fn finish(self) -> Result<()> {
        if let (Some(top), Some(current), Some(name)) =
            (&self.top, &self.plan.subvolume, &self.old_name)
        {
            std::fs::rename(top.path().join(current), top.path().join(name))
                .with_context(|| t!(L10N, "installer-set-aside-failed"))?;
        }
        Ok(())
    }
}
