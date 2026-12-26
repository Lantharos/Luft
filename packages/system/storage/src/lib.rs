pub mod btrfs;

use std::path::{Component, Path};

const MARKER: &str = "/sysroot/luft-accounts";
const DRIVES: [&str; 4] = ["/mnt", "/media", "/run/media", "/var/mnt"];

/// What stands in for `/` on the encrypted volume, holding the private folders of `/etc` and
/// `/var` by their usual paths.
pub const MACHINE: &str = "/run/trustd/machine/state/os/default";

/// The folders of `/var` that an administrator has the encrypted volume keep, one per line.
pub const KEPT_FOLDERS: &str = "/var/usrlocal/etc/luft/encrypted-folders";

const LARGEST_RESERVE: u64 = 4 << 30;

/// How much of an encrypted volume of `size` bytes homes leave free for the system.
pub fn reserve(size: u64) -> u64 {
    LARGEST_RESERVE.min(size / 16)
}

/// What `/etc` always has from the signed image on a computer with encrypted homes.
pub const PROTECTED: &[&str] = &[
    "NetworkManager",
    "anacrontab",
    "authselect",
    "bashrc",
    "binfmt.d",
    "containers",
    "credstore",
    "credstore.encrypted",
    "cron.d",
    "cron.daily",
    "cron.hourly",
    "cron.monthly",
    "cron.weekly",
    "crontab",
    "crypto-policies",
    "crypttab",
    "dbus-1",
    "egl",
    "environment",
    "environment.d",
    "extensions",
    "fonts",
    "fprintd.conf",
    "glvnd",
    "greetd",
    "init.d",
    "ld.so.cache",
    "ld.so.conf",
    "ld.so.conf.d",
    "ld.so.preload",
    "login.defs",
    "modprobe.d",
    "modules-load.d",
    "nsswitch.conf",
    "p11-kit",
    "pam.d",
    "pam_pkcs11",
    "pkcs11",
    "pki/rpm-gpg",
    "pki/tls",
    "polkit-1",
    "profile",
    "profile.d",
    "rc.d",
    "reader.conf.d",
    "request-key.conf",
    "request-key.d",
    "security",
    "selinux",
    "shells",
    "ssh/sshd_config",
    "ssh/sshd_config.d",
    "sudo.conf",
    "sudoers",
    "sudoers.d",
    "sysconfig",
    "sysctl.conf",
    "sysctl.d",
    "systemd",
    "sysusers.d",
    "tmpfiles.d",
    "udev",
    "userdb",
    "vulkan",
    "wireplumber",
    "xdg",
];

/// The certificate index in `/etc/pki/tls`, which stays writable.
pub const CERTIFICATES: &str = "/etc/pki/tls/certs";

/// Whether homes are encrypted on their own, next to a system partition anyone can read.
pub fn encrypted_homes() -> bool {
    Path::new(MARKER).exists()
}

/// The entry of [`PROTECTED`] that decides what's at `path`.
pub fn protected(path: &Path) -> Option<&'static str> {
    if path.starts_with(CERTIFICATES) {
        return None;
    }
    let inside = path.strip_prefix("/etc").ok()?;
    PROTECTED
        .iter()
        .find(|name| inside.starts_with(name))
        .copied()
}

/// Whether a drive may be mounted at `folder` at startup when homes are encrypted.
pub fn holds_drives(folder: &Path) -> bool {
    folder
        .components()
        .all(|part| matches!(part, Component::RootDir | Component::Normal(_)))
        && DRIVES
            .iter()
            .any(|drives| folder.starts_with(drives) && folder != Path::new(drives))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_what_the_image_decides() {
        let found = |path: &str| protected(Path::new(path));
        assert_eq!(found("/etc/profile.d/ccache.sh"), Some("profile.d"));
        assert_eq!(found("/etc/pki/tls/openssl.cnf"), Some("pki/tls"));
        assert_eq!(found("/etc/crontab"), Some("crontab"));
        assert_eq!(found("/etc/profile.data"), None);
        assert_eq!(found("/etc/pki/tls/certs/own.pem"), None);
        assert_eq!(found("/etc/pki/nssdb"), None);
        assert_eq!(found("/var/lib/profile.d"), None);
    }

    #[test]
    fn drives_only_go_where_nothing_else_is() {
        for allowed in ["/mnt/data", "/var/mnt/data/old", "/run/media/me/disk"] {
            assert!(holds_drives(Path::new(allowed)), "{allowed}");
        }
        for refused in ["/mnt", "/mnt/../etc", "mnt/data", "/home/me/drive", "none"] {
            assert!(!holds_drives(Path::new(refused)), "{refused}");
        }
    }
}
