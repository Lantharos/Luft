//! Luft images, from the registry or built on this computer, through Podman.

use anyhow::{Context, Result, bail};
use luft_machines::types::{NIGHTLY, STABLE};

const LOCAL: &str = "localhost/luft";

pub struct Image {
    pub reference: String,
    pub id: String,
    pub size: u64,
    /// The image the installed system takes its updates from.
    pub follows: String,
}

pub fn reference(image: Option<&str>) -> &str {
    match image {
        None | Some("nightly") => NIGHTLY,
        Some("stable") => STABLE,
        Some(other) => other,
    }
}

pub async fn podman(arguments: &[&str]) -> Result<String> {
    let output = tokio::process::Command::new("podman")
        .args(arguments)
        .stdin(std::process::Stdio::null())
        .output()
        .await
        .context("Podman isn't installed")?;
    if !output.status.success() {
        bail!(
            "podman {} failed: {}",
            arguments[0],
            String::from_utf8_lossy(&output.stderr).trim()
        );
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

/// The Luft images built on this computer, newest first.
pub async fn local() -> Vec<String> {
    let listed = podman(&[
        "images",
        "--sort",
        "created",
        "--format",
        "{{.Repository}}:{{.Tag}}",
        "--filter",
        &format!("reference={LOCAL}"),
    ])
    .await;
    listed
        .unwrap_or_default()
        .lines()
        .filter(|image| image.starts_with(&format!("{LOCAL}:")))
        .map(str::to_owned)
        .collect()
}

async fn id_of(reference: &str) -> Option<String> {
    podman(&["image", "inspect", "--format", "{{.Id}}", reference])
        .await
        .ok()
}

/// Removes an image a newer download took the name of, unless it has another.
async fn forget(id: &str) -> Result<()> {
    let names = podman(&["image", "inspect", "--format", "{{len .RepoTags}}", id]).await?;
    if names == "0" {
        podman(&["rmi", id]).await?;
    }
    Ok(())
}

/// The image, downloaded when this computer doesn't have it or the registry
/// has a newer one. The one it replaces is removed.
pub async fn fetch(reference: &str) -> Result<Image> {
    let before = id_of(reference).await;
    if before.is_none() || !reference.starts_with("localhost/") {
        podman(&["pull", "--quiet", "--policy=newer", reference])
            .await
            .with_context(|| format!("{reference} couldn't be downloaded"))?;
    }
    let inspected = podman(&[
        "image",
        "inspect",
        "--format",
        "{{.Id}} {{.Size}}",
        reference,
    ])
    .await?;
    let (id, size) = inspected
        .split_once(' ')
        .context("Podman didn't describe the image")?;
    if let Some(older) = before.filter(|older| older != id) {
        let _ = forget(&older).await;
    }
    let follows = if reference == STABLE || reference.starts_with("localhost/") {
        STABLE
    } else {
        NIGHTLY
    };
    Ok(Image {
        reference: reference.to_owned(),
        id: id.to_owned(),
        size: size.parse()?,
        follows: follows.to_owned(),
    })
}
