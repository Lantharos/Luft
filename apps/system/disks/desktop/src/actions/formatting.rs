use std::str::FromStr;

use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::Variant;

use super::guard::Guard;
use super::{encryption, hold, mounting, permission};
use crate::l10n::L10N;
use crate::udisks::{self, BLOCK, Options, TABLE, no_options};

const ALIGNMENT: u64 = 1024 * 1024;
const LARGE_TABLE: u64 = 2 * 1024 * 1024 * 1024 * 1024;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Type)]
#[serde(rename_all = "lowercase")]
pub enum Filesystem {
    Ext4,
    Btrfs,
    Exfat,
    Ntfs,
    Vfat,
    Xfs,
    F2fs,
    Swap,
}

impl Filesystem {
    const ALL: [Self; 8] = [
        Self::Ext4,
        Self::Btrfs,
        Self::Exfat,
        Self::Ntfs,
        Self::Vfat,
        Self::Xfs,
        Self::F2fs,
        Self::Swap,
    ];

    fn as_str(self) -> &'static str {
        match self {
            Self::Ext4 => "ext4",
            Self::Btrfs => "btrfs",
            Self::Exfat => "exfat",
            Self::Ntfs => "ntfs",
            Self::Vfat => "vfat",
            Self::Xfs => "xfs",
            Self::F2fs => "f2fs",
            Self::Swap => "swap",
        }
    }

    fn owned(self) -> bool {
        matches!(self, Self::Ext4 | Self::Btrfs | Self::Xfs | Self::F2fs)
    }
}

impl FromStr for Filesystem {
    type Err = String;

    fn from_str(name: &str) -> Result<Self, String> {
        Self::ALL
            .into_iter()
            .find(|filesystem| filesystem.as_str() == name)
            .ok_or_else(|| format!("{name} isn't offered here"))
    }
}

#[derive(Deserialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct Format {
    pub filesystem: Filesystem,
    pub label: String,
    pub passphrase: Option<String>,
    pub remember: bool,
    pub erase: bool,
}

/// Whether a filesystem can be made and resized here.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Support {
    filesystem: Filesystem,
    available: bool,
    missing: String,
    resize: u64,
}

pub async fn supported() -> Vec<Support> {
    let mut supported = Vec::with_capacity(Filesystem::ALL.len());
    for filesystem in Filesystem::ALL {
        let (available, missing) =
            udisks::manager::<(bool, String)>("CanFormat", &(filesystem.as_str(),))
                .await
                .unwrap_or((false, String::new()));
        let (resizable, resize, _) =
            udisks::manager::<(bool, u64, String)>("CanResize", &(filesystem.as_str(),))
                .await
                .unwrap_or((false, 0, String::new()));
        supported.push(Support {
            filesystem,
            available,
            missing,
            resize: if resizable { resize } else { 0 },
        });
    }
    supported
}

impl Format {
    pub fn plain(filesystem: &str, label: String) -> Result<Self, String> {
        Ok(Self {
            filesystem: filesystem.parse()?,
            label,
            passphrase: None,
            remember: false,
            erase: false,
        })
    }

    fn options(&self, erase: bool, typed: bool) -> Options<'_> {
        let mut options = no_options();
        options.insert("label", Variant::from(self.label.as_str()));
        options.insert("update-partition-type", Variant::from(typed));
        if self.filesystem.owned() {
            options.insert("take-ownership", Variant::from(true));
        }
        if self.filesystem == Filesystem::Ext4 {
            options.insert("mkfs-args", Variant::from(vec!["-m", "0"]));
        }
        if erase && self.erase {
            options.insert("erase", Variant::from("zero"));
        }
        if let Some(passphrase) = self
            .passphrase
            .as_deref()
            .filter(|passphrase| !passphrase.is_empty())
        {
            options.insert("encrypt.passphrase", Variant::from(passphrase));
            options.insert("encrypt.type", Variant::from("luks2"));
        }
        options
    }

    async fn remember(&self, block: &str) -> Result<(), String> {
        match self.passphrase.as_deref() {
            Some(passphrase) if self.remember && !passphrase.is_empty() => {
                encryption::remember(block, passphrase).await
            }
            _ => Ok(()),
        }
    }
}

pub async fn format_volume(block: &str, format: &Format) -> Result<(), String> {
    Guard::spare(block).await?;
    let _leave = permission::ask_over(block).await?;
    let reason = t!(L10N, "disks-hold-formatting");
    hold::during(&reason, format_partition(block, format)).await
}

/// Formats a partition that may be, with nothing asked first.
pub(crate) async fn format_partition(block: &str, format: &Format) -> Result<(), String> {
    let objects = udisks::objects().await?;
    mounting::release_in(&objects, block).await?;
    let mut options = format.options(true, true);
    options.extend(mounting::tear_down(&objects, block));
    udisks::run(
        block,
        BLOCK,
        "Format",
        &(format.filesystem.as_str(), options),
    )
    .await?;
    format.remember(block).await
}

/// Makes one partition out of a whole drive, with a table that older computers can read when
/// `older`.
pub async fn format_drive(
    block: &str,
    size: u64,
    older: bool,
    format: &Format,
) -> Result<(), String> {
    Guard::spare(block).await?;
    let _leave = permission::ask_over(block).await?;
    let reason = t!(L10N, "disks-hold-formatting");
    hold::during(&reason, replace_table(block, size, older, format)).await
}

async fn replace_table(block: &str, size: u64, older: bool, format: &Format) -> Result<(), String> {
    let objects = udisks::objects().await?;
    mounting::release_all(&objects, block).await?;
    let table = if older && size < LARGE_TABLE {
        "dos"
    } else {
        "gpt"
    };
    let mut options = mounting::tear_down(&objects, block);
    if format.erase {
        options.insert("erase", Variant::from("zero"));
    }
    udisks::run(block, BLOCK, "Format", &(table, options)).await?;
    let created = create(block, (ALIGNMENT, 0), ("", ""), format).await?;
    format.remember(&created).await
}

pub(crate) async fn create(
    table: &str,
    (offset, size): (u64, u64),
    (kind, name): (&str, &str),
    format: &Format,
) -> Result<String, String> {
    udisks::created(
        table,
        TABLE,
        "CreatePartitionAndFormat",
        &(
            offset,
            size,
            kind,
            name,
            no_options(),
            format.filesystem.as_str(),
            format.options(false, kind.is_empty()),
        ),
    )
    .await
}
