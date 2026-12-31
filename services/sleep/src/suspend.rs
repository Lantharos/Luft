use std::fs;
use std::os::fd::OwnedFd;
use std::os::unix::process::CommandExt;
use std::process::Command;
use std::time::Duration;

use anyhow::{Context, bail};
use rustix::time::{
    ClockId, Itimerspec, TimerfdClockId, TimerfdFlags, TimerfdTimerFlags, Timespec, clock_gettime,
    timerfd_create, timerfd_settime,
};

use crate::battery;
use crate::plan::{Plan, Step, woken_by_alarm};

const SYSTEMD_SLEEP: &str = "/usr/lib/systemd/systemd-sleep";
const FREEZE_SESSIONS: &str = "SYSTEMD_SLEEP_FREEZE_USER_SESSIONS";
const SESSIONS: &str = "user.slice";
const LIDS: &str = "/proc/acpi/button/lid";
const POWER_OFF: &str = "luft-sleep-power-off.service";
const DRAIN: &str = "/var/lib/luft-sleep/drain";
const SETTLE: Duration = Duration::from_secs(3);

struct Alarm(OwnedFd);

impl Alarm {
    fn new() -> rustix::io::Result<Self> {
        timerfd_create(TimerfdClockId::BoottimeAlarm, TimerfdFlags::CLOEXEC).map(Self)
    }

    fn ring_in(&self, wait: Duration) -> rustix::io::Result<()> {
        let at = Itimerspec {
            it_interval: Timespec::default(),
            it_value: Timespec {
                tv_sec: wait.as_secs() as i64,
                tv_nsec: i64::from(wait.subsec_nanos()),
            },
        };
        timerfd_settime(&self.0, TimerfdTimerFlags::empty(), &at).map(|_| ())
    }
}

fn boot_time() -> Duration {
    let now = clock_gettime(ClockId::Boottime);
    Duration::new(now.tv_sec as u64, now.tv_nsec as u32)
}

fn lid_closed() -> Option<bool> {
    let lid = fs::read_dir(LIDS).ok()?.flatten().next()?;
    let state = fs::read_to_string(lid.path().join("state")).ok()?;
    Some(state.contains("closed"))
}

fn remembered_drain() -> Option<f64> {
    fs::read_to_string(DRAIN).ok()?.trim().parse().ok()
}

fn remember_drain(plan: &Plan) {
    if let Some(drain) = plan.learned()
        && let Err(error) = fs::write(DRAIN, drain.to_string())
    {
        eprintln!("Couldn't remember how fast the battery drains: {error}");
    }
}

/// Keeps everyone's session still between the checks too, until the unit thaws them as it stops.
fn freeze_sessions() -> anyhow::Result<()> {
    if std::env::var_os(FREEZE_SESSIONS).is_some() {
        return Ok(());
    }
    let status = Command::new("/usr/bin/systemctl")
        .args(["freeze", SESSIONS])
        .status()?;
    if !status.success() {
        eprintln!("The sessions couldn't be frozen ({status})");
    }
    Ok(())
}

fn sleep() -> anyhow::Result<()> {
    let status = Command::new(SYSTEMD_SLEEP)
        .arg("suspend")
        .env(FREEZE_SESSIONS, "0")
        .status()?;
    if !status.success() {
        bail!("The computer couldn't sleep ({status})");
    }
    Ok(())
}

fn power_off_after_waking() -> anyhow::Result<()> {
    let status = Command::new("/usr/bin/systemctl")
        .args(["start", "--no-block", POWER_OFF])
        .status()?;
    if !status.success() {
        bail!("The computer couldn't be shut down ({status})");
    }
    Ok(())
}

pub fn run() -> anyhow::Result<()> {
    let Some(reading) = battery::read() else {
        return Err(Command::new(SYSTEMD_SLEEP).arg("suspend").exec().into());
    };
    let alarm = Alarm::new().context("Couldn't set a wake-up alarm")?;
    let closed_lid = lid_closed() == Some(true);
    let (mut plan, mut wait) = Plan::start(boot_time(), reading, remembered_drain());
    freeze_sessions()?;
    loop {
        let due = boot_time() + wait;
        alarm.ring_in(wait)?;
        sleep()?;
        let woke = boot_time();
        if !woken_by_alarm(due, woke) || (closed_lid && lid_closed() == Some(false)) {
            return Ok(());
        }
        let Some(reading) = battery::read() else {
            return Ok(());
        };
        let step = plan.woke(woke.max(due), reading);
        remember_drain(&plan);
        match step {
            Step::SleepFor(next) => {
                eprintln!(
                    "Battery at {:.0}%, sleeping again for {} minutes",
                    reading.level,
                    next.as_secs() / 60
                );
                wait = next;
                std::thread::sleep(SETTLE);
                if closed_lid && lid_closed() == Some(false) {
                    return Ok(());
                }
            }
            Step::PowerOff => {
                eprintln!(
                    "Battery at {:.0}%, shutting down instead of sleeping on",
                    reading.level
                );
                return power_off_after_waking();
            }
        }
    }
}
