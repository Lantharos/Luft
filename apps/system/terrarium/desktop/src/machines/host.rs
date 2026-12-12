//! What this computer can give a machine, and the Luft images built on it.

use luft_app::portal::{self, Filter};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;

const GIB: u64 = 1 << 30;
const KEPT_FOR_THE_HOST: u64 = 4 * GIB;
const LOCAL_IMAGES: &str = "localhost/luft";
const DISC_PATTERNS: &[&str] = &["*.iso", "*.img"];

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Host {
    /// The most memory a machine can get, leaving this computer enough.
    pub memory_mb: u32,
    pub cpus: u32,
    /// Luft images built on this computer, newest first.
    pub images: Vec<String>,
    /// Whether machines can get this computer's graphics card.
    pub graphics: bool,
}

fn memory() -> u64 {
    std::fs::read_to_string("/proc/meminfo")
        .ok()
        .and_then(|info| {
            info.lines()
                .find_map(|line| line.strip_prefix("MemTotal:"))
                .and_then(|value| {
                    value
                        .trim()
                        .trim_end_matches("kB")
                        .trim()
                        .parse::<u64>()
                        .ok()
                })
        })
        .map_or(0, |kib| kib * 1024)
}

async fn images() -> Vec<String> {
    let listed = tokio::process::Command::new("podman")
        .args([
            "images",
            "--sort",
            "created",
            "--format",
            "{{.Repository}}:{{.Tag}}",
            "--filter",
            &format!("reference={LOCAL_IMAGES}"),
        ])
        .stdin(std::process::Stdio::null())
        .output()
        .await;
    listed
        .map(|output| {
            String::from_utf8_lossy(&output.stdout)
                .lines()
                .filter(|image| image.starts_with(&format!("{LOCAL_IMAGES}:")))
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

pub async fn host() -> Host {
    let memory = memory().saturating_sub(KEPT_FOR_THE_HOST).max(2 * GIB);
    Host {
        memory_mb: (memory / (1 << 20)) as u32,
        cpus: std::thread::available_parallelism().map_or(1, |cpus| cpus.get() as u32),
        images: images().await,
        graphics: luft_machines::graphics::accelerated(),
    }
}

pub async fn choose_disc() -> Result<Option<String>, String> {
    let filter = Filter {
        name: &t!(L10N, "terrarium-disc-images"),
        patterns: DISC_PATTERNS
            .iter()
            .map(|&pattern| pattern.to_owned())
            .collect(),
    };
    let Some(uri) = portal::open_file(&t!(L10N, "terrarium-choose-disc"), filter).await? else {
        return Ok(None);
    };
    portal::uri_path(&uri)
        .map(|path| Some(path.to_string_lossy().into_owned()))
        .ok_or_else(|| t!(L10N, "terrarium-disc-not-local"))
}
