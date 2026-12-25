use std::path::Path;

use anyhow::{Context, Result};

use super::esp::Esp;
use super::options::{self, LoadOption};
use crate::system::host::blocks;
use crate::system::host::command::Tool;

const SYSTEMD_BOOT: &str = "Linux Boot Manager";
const PARTITIONS: &str = "/dev/disk/by-partuuid";

#[derive(Clone, Copy)]
pub struct Entry {
    pub label: &'static str,
    pub loader: &'static str,
}

pub fn partition_of(esp: &Esp) -> Result<String> {
    blocks::partuuid(&esp.name).context("The EFI system partition has no GUID")
}

impl Entry {
    fn starts_with(self, option: &LoadOption, partition: &str) -> bool {
        option.partition.as_deref() == Some(partition)
            && option.path.eq_ignore_ascii_case(self.loader)
    }

    fn leads_nowhere(self, option: &LoadOption, partition: &str) -> bool {
        option.label == self.label
            && option.partition.as_deref().is_some_and(|on| {
                if on == partition {
                    !self.starts_with(option, partition)
                } else {
                    !Path::new(PARTITIONS).join(on).exists()
                }
            })
    }

    fn number(self, options: &[LoadOption], partition: &str) -> Option<u16> {
        options
            .iter()
            .find(|option| option.label == self.label && self.starts_with(option, partition))
            .map(|option| option.number)
    }

    /// Makes the firmware list this entry for `esp`, and forget those that
    /// start a partition that's gone.
    pub fn ensure(self, esp: &Esp, options: &mut Vec<LoadOption>) -> Result<()> {
        let partition = partition_of(esp)?;
        forget(options, |option| {
            self.leads_nowhere(option, &partition)
                || (option.label == SYSTEMD_BOOT
                    && option.partition.as_deref() == Some(&*partition))
        })?;
        if options
            .iter()
            .any(|option| self.starts_with(option, &partition))
        {
            return Ok(());
        }
        Tool::new("efibootmgr")
            .arg("--create")
            .arg("--disk")
            .arg(format!("/dev/{}", esp.disk))
            .arg("--part")
            .arg(esp.partition.to_string())
            .args(["--label", self.label, "--loader", self.loader])
            .status()?;
        *options = options::all();
        Ok(())
    }

    pub fn start_next(self, options: &[LoadOption], partition: &str) -> Result<()> {
        self.number(options, partition).map_or(Ok(()), start_next)
    }
}

pub fn delete(option: &LoadOption) -> Result<()> {
    Tool::new("efibootmgr")
        .args(["--bootnum", &format!("{:04X}", option.number)])
        .arg("--delete-bootnum")
        .status()
}

fn forget(
    options: &mut Vec<LoadOption>,
    mut doomed: impl FnMut(&LoadOption) -> bool,
) -> Result<()> {
    options
        .extract_if(.., |option| doomed(option))
        .try_for_each(|option| delete(&option))
}

pub fn remove(label: &str, options: &mut Vec<LoadOption>) -> Result<()> {
    forget(options, |option| option.label == label)
}

fn start_next(number: u16) -> Result<()> {
    Tool::new("efibootmgr")
        .args(["--bootnext", &format!("{number:04X}")])
        .status()
}

pub fn start_label_next(label: &str) -> Result<()> {
    let number = options::all()
        .iter()
        .find(|option| option.label == label)
        .map(|option| option.number)
        .context("The firmware lost the start entry")?;
    start_next(number)
}

/// The partition the first of `entries` in the firmware's order starts from.
pub fn first_partition(entries: &[Entry], options: &[LoadOption]) -> Option<String> {
    options::order()
        .iter()
        .filter_map(|number| options.iter().find(|option| option.number == *number))
        .find_map(|option| {
            let partition = option.partition.as_deref()?;
            entries
                .iter()
                .any(|entry| option.label == entry.label && entry.starts_with(option, partition))
                .then(|| partition.to_owned())
        })
}

pub fn put_first(entries: &[Entry], options: &[LoadOption], partition: &str) -> Result<()> {
    let mut order: Vec<u16> = entries
        .iter()
        .filter_map(|entry| entry.number(options, partition))
        .collect();
    let before = options::order();
    for number in &before {
        if !order.contains(number) {
            order.push(*number);
        }
    }
    if order == before {
        return Ok(());
    }
    let order: Vec<String> = order.iter().map(|number| format!("{number:04X}")).collect();
    Tool::new("efibootmgr")
        .args(["--bootorder", &order.join(",")])
        .status()
}
