//! What this computer can give a machine, and the Luft images built on it.

use luft_machines::types::Memory;
use serde::Serialize;
use specta::Type;

const LOCAL_IMAGES: &str = "localhost/luft";

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Host {
    /// The memory a machine sees unless it's limited, the most a limit can be.
    pub memory_mb: u32,
    pub processors: u32,
    /// Luft images built on this computer, newest first.
    pub images: Vec<String>,
    /// Whether machines can get this computer's graphics card.
    pub graphics: bool,
}

fn memory_mb() -> u64 {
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
        .map_or(0, |kib| kib / 1024)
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

impl Host {
    pub async fn read() -> Self {
        Self {
            memory_mb: Memory::shared_mb(memory_mb()),
            processors: std::thread::available_parallelism()
                .map_or(1, |threads| threads.get() as u32),
            images: images().await,
            graphics: luft_machines::graphics::accelerated(),
        }
    }
}
