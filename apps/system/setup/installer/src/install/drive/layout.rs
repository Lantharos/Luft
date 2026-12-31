use crate::L10N;
use luft_i18n::t;
use luft_partitions::{Planned, ROOT_NAME, ROOT_TYPE, STATE_TYPE, Span};

pub use luft_partitions::{ESP_TYPE, Startup, XBOOTLDR_TYPE};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Role {
    Esp,
    Xbootldr,
    Root,
    State,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Part {
    pub role: Role,
    pub offset: u64,
    pub size: u64,
}

impl Role {
    pub fn partition_type(self) -> &'static str {
        match self {
            Self::Esp => ESP_TYPE,
            Self::Xbootldr => XBOOTLDR_TYPE,
            Self::Root => ROOT_TYPE,
            Self::State => STATE_TYPE,
        }
    }

    pub fn filesystem(self) -> (&'static str, &'static str) {
        match self {
            Self::Esp => ("vfat", "EFI"),
            Self::Xbootldr => ("vfat", "LUFT-BOOT"),
            Self::Root => ("btrfs", "luft"),
            Self::State => ("crypto_LUKS", "Luft data"),
        }
    }

    pub fn creation_failed(self) -> String {
        match self {
            Self::Esp => t!(L10N, "installer-esp-partition-failed"),
            Self::Xbootldr => t!(L10N, "installer-startup-partition-failed"),
            Self::State | Self::Root => t!(L10N, "installer-root-partition-failed"),
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Esp => "EFI system partition",
            Self::Xbootldr => "Luft startup",
            Self::Root => ROOT_NAME,
            Self::State => "Luft data",
        }
    }
}

fn parts(planned: Planned) -> Vec<Part> {
    [
        (Role::Esp, planned.esp),
        (Role::Xbootldr, planned.startup),
        (Role::Root, Some(planned.root)),
    ]
    .into_iter()
    .filter_map(|(role, span)| {
        span.map(|span| Part {
            role,
            offset: span.offset,
            size: span.size,
        })
    })
    .collect()
}

pub fn whole_drive(size: u64) -> Vec<Part> {
    parts(luft_partitions::within(
        luft_partitions::whole_drive(size),
        Startup::NewEsp,
    ))
}

pub fn within(offset: u64, size: u64, startup: Startup) -> Vec<Part> {
    parts(luft_partitions::within(Span { offset, size }, startup))
}

pub fn separate(parts: &[Part]) -> anyhow::Result<Vec<Part>> {
    let mut parts = parts.to_vec();
    let root = parts
        .last_mut()
        .filter(|part| part.role == Role::Root)
        .ok_or_else(|| anyhow::anyhow!(t!(L10N, "installer-no-root")))?;
    let gib = 1 << 30;
    anyhow::ensure!(root.size >= 28 * gib, t!(L10N, "installer-size-wont-fit"));
    let system = (root.size - 8 * gib).min(32 * gib) / gib * gib;
    let state = Part {
        role: Role::State,
        offset: root.offset + system,
        size: root.size - system,
    };
    root.size = system;
    parts.push(state);
    Ok(parts)
}
