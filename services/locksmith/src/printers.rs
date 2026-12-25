use std::collections::BTreeSet;
use std::fs;
use std::process::Command;

use anyhow::{Context, Result, bail};
use luft_policy::{ManagedPrinter, Policy};

use crate::run;

pub const ADDED: &str = "/var/lib/locksmith/printers";

fn queue(printer: &ManagedPrinter) -> String {
    printer
        .name
        .chars()
        .map(|letter| {
            if letter.is_ascii_alphanumeric() {
                letter
            } else {
                '_'
            }
        })
        .collect()
}

fn queues() -> Result<BTreeSet<String>> {
    let listed = Command::new("lpstat")
        .arg("-e")
        .output()
        .context("Running lpstat")?;
    if !listed.status.success() {
        bail!("lpstat -e failed: {}", listed.status);
    }
    Ok(String::from_utf8_lossy(&listed.stdout)
        .lines()
        .map(str::to_owned)
        .collect())
}

/// Adds the printers the policy hands out as driverless queues, which asks each printer what
/// it can do, and removes the ones it no longer lists.
pub fn apply(policy: &Policy) -> Result<()> {
    let earlier: BTreeSet<String> = fs::read_to_string(ADDED)
        .unwrap_or_default()
        .lines()
        .map(str::to_owned)
        .collect();
    let listed: BTreeSet<String> = policy.printers.iter().map(queue).collect();
    let mut failed = None;
    let mut kept = listed.clone();
    let gone: Vec<&String> = earlier.difference(&listed).collect();
    if !gone.is_empty() {
        let queues = queues()?;
        for gone in gone.into_iter().filter(|gone| queues.contains(*gone)) {
            if let Err(error) = run("lpadmin", &["-x", gone]) {
                failed = Some(error);
                kept.insert(gone.clone());
            }
        }
    }
    let list: String = kept.iter().map(|name| format!("{name}\n")).collect();
    fs::write(ADDED, list)?;
    for printer in &policy.printers {
        let name = queue(printer);
        let options = ["-p", &name, "-D", &printer.name, "-v", &printer.address];
        let enabled = ["-m", "everywhere", "-o", "printer-is-shared=false", "-E"];
        if let Err(error) = run("lpadmin", &[&options[..], &enabled[..]].concat()) {
            failed = Some(error);
        }
    }
    failed.map_or(Ok(()), Err)
}
