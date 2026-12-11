//! Luft images, from the registry or built on this computer, through Podman.

use anyhow::{Context, Result, bail};
use luft_machines::types::{NIGHTLY, STABLE};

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

/// The image, downloaded first when this computer doesn't have it.
pub async fn fetch(reference: &str) -> Result<Image> {
    let present = tokio::process::Command::new("podman")
        .args(["image", "exists", reference])
        .status()
        .await
        .context("Podman isn't installed")?
        .success();
    if !present {
        podman(&["pull", "--quiet", reference])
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
