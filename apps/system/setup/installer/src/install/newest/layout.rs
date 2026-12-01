use std::path::Path;

use anyhow::Result;
use containers_image_proxy::oci_spec::image::Digest;
use serde_json::json;

use super::images::{Image, Manifest};

const MANIFEST_TYPE: &str = "application/vnd.oci.image.manifest.v1+json";

/// Writes an OCI layout holding the image's manifest and configuration, for bootc to install
/// from once every layer is in the new system's repository.
pub fn write(folder: &Path, image: &Image, manifest: &Manifest) -> Result<()> {
    let blobs = folder.join("blobs/sha256");
    std::fs::create_dir_all(&blobs)?;
    let blob =
        |digest: &Digest, content: &[u8]| std::fs::write(blobs.join(digest.digest()), content);
    blob(&manifest.digest, &manifest.raw)?;
    blob(&manifest.config, &image.raw_config)?;
    std::fs::write(
        folder.join("oci-layout"),
        r#"{"imageLayoutVersion":"1.0.0"}"#,
    )?;
    let index = json!({
        "schemaVersion": 2,
        "manifests": [{
            "mediaType": MANIFEST_TYPE,
            "digest": manifest.digest.to_string(),
            "size": manifest.raw.len(),
        }],
    });
    std::fs::write(folder.join("index.json"), serde_json::to_vec(&index)?)?;
    Ok(())
}
