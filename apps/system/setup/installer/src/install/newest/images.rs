use std::collections::HashMap;
use std::iter::zip;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result, ensure};
use containers_image_proxy::oci_spec::image::{
    Digest, ImageConfiguration, ImageManifest, MediaType,
};
use containers_image_proxy::{ImageProxy, ImageProxyConfig, OpenedImage};
use luft_variant::Version;

use super::lease::{self, Lease};

const VERSION: &str = "org.opencontainers.image.version";
const NVIDIA_DRIVER: &str = "com.lantharos.nvidia-driver";

pub struct Layer {
    pub diff_id: Digest,
    pub blob: Digest,
    pub size: u64,
    pub media_type: MediaType,
}

pub struct Image {
    pub proxy: ImageProxy,
    pub opened: OpenedImage,
    pub raw_config: Vec<u8>,
    pub layers: Vec<Layer>,
    labels: HashMap<String, String>,
}

pub struct Manifest {
    pub digest: Digest,
    pub raw: Vec<u8>,
    pub config: Digest,
}

impl Image {
    pub async fn on_stick(reference: &str) -> Result<Self> {
        let proxy = ImageProxy::new().await?;
        let opened = proxy.open_image(reference).await?;
        let raw_config = proxy.fetch_config_raw(&opened).await?;
        let layers = proxy
            .get_layer_info(&opened)
            .await?
            .context("skopeo can't describe the layers on the stick")?
            .into_iter()
            .map(|layer| Layer {
                diff_id: layer.digest.clone(),
                blob: layer.digest,
                size: layer.size,
                media_type: layer.media_type,
            })
            .collect();
        Self::new(proxy, opened, raw_config, layers)
    }

    /// Opens `reference` in its registry, which skopeo only does when the image carries the
    /// signatures `policy` asks for. The connection lasts as long as the lease.
    pub async fn in_registry(reference: &str, policy: &Path) -> Result<(Self, Manifest, Lease)> {
        let mut skopeo = Command::new("setpriv");
        skopeo
            .args(["--pdeathsig", "SIGTERM", "--", "skopeo", "--policy"])
            .arg(policy);
        let mut config = ImageProxyConfig::default();
        config.skopeo_cmd = Some(skopeo);
        let (proxy, lease) = lease::proxy(config).await?;
        let opened = proxy.open_image(&format!("docker://{reference}")).await?;
        let (digest, raw) = proxy.fetch_manifest_raw_oci(&opened).await?;
        let digest: Digest = digest.parse()?;
        ensure!(
            composefs_oci::sha256_content_digest(&raw) == digest,
            "The manifest of {reference} doesn't match its digest"
        );
        let parsed = ImageManifest::from_reader(raw.as_slice())?;
        let raw_config = proxy.fetch_config_raw(&opened).await?;
        let config = ImageConfiguration::from_reader(raw_config.as_slice())?;
        let diff_ids = config.rootfs().diff_ids();
        ensure!(
            diff_ids.len() == parsed.layers().len(),
            "{reference} names {} layers but describes {}",
            parsed.layers().len(),
            diff_ids.len()
        );
        let layers = zip(parsed.layers(), diff_ids)
            .map(|(blob, diff_id)| {
                Ok(Layer {
                    diff_id: diff_id.parse()?,
                    blob: blob.digest().clone(),
                    size: blob.size(),
                    media_type: blob.media_type().clone(),
                })
            })
            .collect::<Result<_>>()?;
        let manifest = Manifest {
            digest,
            raw,
            config: parsed.config().digest().clone(),
        };
        Ok((
            Self::new(proxy, opened, raw_config, layers)?,
            manifest,
            lease,
        ))
    }

    fn new(
        proxy: ImageProxy,
        opened: OpenedImage,
        raw_config: Vec<u8>,
        layers: Vec<Layer>,
    ) -> Result<Self> {
        let labels = ImageConfiguration::from_reader(raw_config.as_slice())?
            .config()
            .as_ref()
            .and_then(|config| config.labels().clone())
            .unwrap_or_default();
        Ok(Self {
            proxy,
            opened,
            raw_config,
            layers,
            labels,
        })
    }

    pub fn version(&self) -> &str {
        self.labels.get(VERSION).map_or("", String::as_str)
    }

    /// Whether this is a later Luft than `stick` on the same channel and for the same graphics.
    pub fn follows(&self, stick: &Image) -> bool {
        follows(&self.labels, &stick.labels)
    }
}

fn follows(newer: &HashMap<String, String>, older: &HashMap<String, String>) -> bool {
    let version =
        |labels: &HashMap<String, String>| labels.get(VERSION).cloned().unwrap_or_default();
    let (newer_version, older_version) = (version(newer), version(older));
    Version::newer(&newer_version, &older_version)
        && Version::is_nightly(&newer_version) == Version::is_nightly(&older_version)
        && newer.contains_key(NVIDIA_DRIVER) == older.contains_key(NVIDIA_DRIVER)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn image(version: &str, nvidia: bool) -> HashMap<String, String> {
        let mut labels = HashMap::from([(VERSION.to_owned(), version.to_owned())]);
        if nvidia {
            labels.insert(NVIDIA_DRIVER.to_owned(), "620.73.04".to_owned());
        }
        labels
    }

    #[test]
    fn a_later_build_of_the_same_channel_and_graphics_follows_the_stick() {
        assert!(follows(
            &image("1.0-nightly.54", false),
            &image("1.0-nightly.47", false)
        ));
        assert!(follows(&image("1.2", true), &image("1.1", true)));
    }

    #[test]
    fn the_stick_stays_when_the_registry_has_nothing_newer_for_it() {
        assert!(!follows(
            &image("1.0-nightly.47", false),
            &image("1.0-nightly.47", false)
        ));
        assert!(!follows(
            &image("1.0-nightly.46", false),
            &image("1.0-nightly.47", false)
        ));
        assert!(!follows(
            &image("1.1-nightly.2", false),
            &image("1.0", false)
        ));
        assert!(!follows(
            &image("1.0-nightly.54", true),
            &image("1.0-nightly.47", false)
        ));
        assert!(!follows(
            &image("1.0-nightly.54", false),
            &image("dev", false)
        ));
    }
}
