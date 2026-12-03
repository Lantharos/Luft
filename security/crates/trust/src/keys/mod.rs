pub mod mok;
pub mod others;
pub mod request;

use std::path::{Path, PathBuf};

use crate::disk::unlock::generations;

pub const CERTIFICATE: &str = "/usr/share/luft/secure-boot/luft.der";
pub const ORGANIZATION_CERTIFICATE: &str = "/usr/share/luft/secure-boot/organization.der";
pub const NEXT_CERTIFICATE: &str = "/usr/share/luft/secure-boot/luft-next.der";

pub fn shipped() -> bool {
    Path::new(CERTIFICATE).exists() && generations::current().is_some()
}

/// The certificates this image's startup is signed with, in the order shim first checks
/// them: Luft's, which signs the boot menu and NVIDIA's driver, then the organization's that
/// signs the startup images of an organization's own image.
pub fn certificate_files() -> Vec<PathBuf> {
    [CERTIFICATE, ORGANIZATION_CERTIFICATE]
        .into_iter()
        .map(PathBuf::from)
        .filter(|path| path.exists())
        .collect()
}

pub fn certificates() -> Vec<Vec<u8>> {
    certificate_files()
        .iter()
        .filter_map(|path| std::fs::read(path).ok())
        .collect()
}

/// The certificates shim measures as it starts this image, each once and in this order: every
/// one that signed the boot menu or the startup image and that shim trusts. Shim checks all of
/// a file's signatures, so the key Luft is moving to counts as soon as shim trusts it, which
/// `with_next` says.
pub fn measured_certificates(with_next: bool) -> Vec<Vec<u8>> {
    let mut measured: Vec<Vec<u8>> = std::fs::read(CERTIFICATE).into_iter().collect();
    measured.extend(next_certificate().filter(|_| with_next));
    measured.extend(std::fs::read(ORGANIZATION_CERTIFICATE));
    measured
}

/// The certificate of the key Luft is moving to. The boot menu and startup images carry its
/// signature beside the current key's.
pub fn next_certificate() -> Option<Vec<u8>> {
    std::fs::read(NEXT_CERTIFICATE).ok()
}
