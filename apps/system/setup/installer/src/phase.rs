use std::path::{Path, PathBuf};

use luft_storage::unclaimed::WaitingFor;

const LIVE_ARGUMENT: &str = "rd.live.image";
const PENDING: &str = "first-boot";

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    Live,
    Handover,
    Unclaimed,
    FirstBoot,
    Installed,
}

impl Phase {
    pub fn name(self) -> &'static str {
        match self {
            Self::Live => "live",
            Self::Handover => "handover",
            Self::Unclaimed => "unclaimed",
            Self::FirstBoot => "first-boot",
            Self::Installed => "installed",
        }
    }
}

pub fn marker(state_dir: &Path) -> PathBuf {
    state_dir.join(PENDING)
}

pub fn pending_user(state_dir: &Path) -> Option<String> {
    std::fs::read_to_string(marker(state_dir))
        .ok()
        .map(|note| note.trim().to_owned())
        .filter(|note| !note.is_empty())
}

pub fn detect(state_dir: &Path) -> Phase {
    let command_line = std::fs::read_to_string("/proc/cmdline").unwrap_or_default();
    if command_line
        .split_whitespace()
        .any(|argument| argument == LIVE_ARGUMENT)
    {
        return Phase::Live;
    }
    match WaitingFor::running() {
        Some(WaitingFor::Installer) => Phase::Handover,
        Some(WaitingFor::Owner) => Phase::Unclaimed,
        None if pending_user(state_dir).is_some() => Phase::FirstBoot,
        None => Phase::Installed,
    }
}
