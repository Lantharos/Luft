mod apps;
mod dconf;
mod devices;
mod kiosk;
mod network;
mod polkit;
mod printers;
mod region;
mod sessions;

use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;
use std::process::{Command, ExitCode};

use anyhow::{Context, Result, bail};
use luft_policy::Policy;

const PUBLISHED: &str = "/run/luft/policy/policy.json";
const DATABASE: &str = "/etc/dconf/db/luft_policy";
const KEYFILES: &str = "/run/luft/policy/keyfiles";
const RULES: &str = "/run/polkit-1/rules.d/00-luft-policy.rules";
const PRINTERS: &str = "printers";
const PRINTERS_UNIT: &str = "locksmith-printers.service";

type Step = (&'static str, fn(&Policy) -> Result<()>);

fn main() -> ExitCode {
    luft_dbus::panics::report();
    let policy = Policy::load();
    let steps: Vec<Step> = if std::env::args().nth(1).as_deref() == Some(PRINTERS) {
        vec![("printers", printers::apply)]
    } else {
        vec![
            ("the published policy", publish),
            ("desktop settings", lock_settings),
            ("polkit rules", lock_actions),
            ("apps", apps::hide),
            ("devices", devices::apply),
            ("networks", network::connections),
            ("certificates", network::certificates),
            ("time zone and language", region::apply),
            ("kiosk", kiosk::apply),
            ("printers", add_printers),
        ]
    };
    let mut applied = ExitCode::SUCCESS;
    for (what, step) in steps {
        if let Err(error) = step(&policy) {
            eprintln!("Couldn't apply the policy for {what}: {error:#}");
            applied = ExitCode::FAILURE;
        }
    }
    applied
}

pub fn run(program: &str, arguments: &[&str]) -> Result<()> {
    let status = Command::new(program)
        .args(arguments)
        .status()
        .with_context(|| format!("Running {program}"))?;
    if !status.success() {
        bail!("{program} {} failed: {status}", arguments.join(" "));
    }
    Ok(())
}

fn replace(path: &str, text: &str) -> Result<()> {
    let staged = format!("{path}.new");
    fs::write(&staged, text).with_context(|| format!("Writing {staged}"))?;
    fs::rename(&staged, path).with_context(|| format!("Replacing {path}"))
}

pub fn remove(path: impl AsRef<Path>) -> Result<()> {
    let path = path.as_ref();
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => {
            Err(error).with_context(|| format!("Removing {}", path.display()))
        }
        _ => Ok(()),
    }
}

fn publish(policy: &Policy) -> Result<()> {
    let text = serde_json::to_string(policy).expect("the policy serializes");
    replace(PUBLISHED, &text)
}

fn lock_actions(policy: &Policy) -> Result<()> {
    match polkit::rules(policy) {
        Some(rules) => replace(RULES, &rules),
        None => remove(RULES),
    }
}

fn add_printers(policy: &Policy) -> Result<()> {
    if policy.printers.is_empty() && !Path::new(printers::ADDED).exists() {
        return Ok(());
    }
    run("systemctl", &["start", "--no-block", PRINTERS_UNIT])
}

fn lock_settings(policy: &Policy) -> Result<()> {
    let locked = dconf::locked(policy);
    let keyfiles = Path::new(KEYFILES);
    let _ = fs::remove_dir_all(keyfiles);
    fs::create_dir_all(keyfiles.join("locks"))?;
    fs::write(keyfiles.join("policy"), dconf::keyfile(&locked))?;
    fs::write(keyfiles.join("locks/policy"), dconf::locks(&locked))?;
    let compiled = format!("{DATABASE}.new");
    let status = Command::new("dconf")
        .arg("compile")
        .arg(&compiled)
        .arg(keyfiles)
        .status()
        .context("Running dconf compile")?;
    fs::remove_dir_all(keyfiles)?;
    if !status.success() {
        bail!("dconf compile couldn't build the locked settings: {status}");
    }
    let previous = OpenOptions::new().write(true).open(DATABASE).ok();
    fs::rename(&compiled, DATABASE).with_context(|| format!("Replacing {DATABASE}"))?;
    if let Some(mut previous) = previous {
        previous
            .write_all(&[0; 8])
            .context("Marking the previous locked settings as replaced")?;
    }
    sessions::tell()
}
