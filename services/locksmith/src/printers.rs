use std::collections::BTreeSet;
use std::fs;

use anyhow::Result;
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

/// Adds the printers the policy hands out as driverless queues, which asks each printer what
/// it can do, and removes the ones it no longer lists.
pub fn apply(policy: &Policy) -> Result<()> {
    let earlier: BTreeSet<String> = fs::read_to_string(ADDED)
        .unwrap_or_default()
        .lines()
        .map(str::to_owned)
        .collect();
    let listed: BTreeSet<String> = policy.printers.iter().map(queue).collect();
    for gone in earlier.difference(&listed) {
        run("lpadmin", &["-x", gone])?;
    }
    let list: String = listed.iter().map(|name| format!("{name}\n")).collect();
    fs::write(ADDED, list)?;
    let mut failed = None;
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
