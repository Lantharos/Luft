use std::fs;
use std::path::Path;

use anyhow::Result;
use luft_policy::Policy;

use crate::{remove, run};

const FLAGS: &str = "/run/luft/policy";
const BLUETOOTH: &str = "bluetooth.service";
const MASKED: &str = "/run/systemd/system/bluetooth.service";

/// A file udev's rules look for, and the devices to tell udev about again when it comes or goes.
struct Flag {
    name: &'static str,
    set: bool,
    devices: &'static [&'static str],
}

fn flags(policy: &Policy) -> [Flag; 3] {
    [
        Flag {
            name: "usb-read-only",
            set: policy.usb.read_only,
            devices: &["--subsystem-match=block", "--property-match=ID_BUS=usb"],
        },
        Flag {
            name: "camera-off",
            set: !policy.devices.camera,
            devices: &["--subsystem-match=video4linux", "--subsystem-match=media"],
        },
        Flag {
            name: "microphone-off",
            set: !policy.devices.microphone,
            devices: &["--subsystem-match=sound"],
        },
    ]
}

/// Raises the flags udev's rules follow, keeping USB drives read-only and cameras and
/// microphones from everyone, and turns Bluetooth off until the policy allows it again.
pub fn apply(policy: &Policy) -> Result<()> {
    for flag in flags(policy) {
        let path = Path::new(FLAGS).join(flag.name);
        if path.exists() == flag.set {
            continue;
        }
        if flag.set {
            fs::write(&path, "")?;
        } else {
            remove(&path)?;
        }
        run(
            "udevadm",
            &[&["trigger", "--action=change"], flag.devices].concat(),
        )?;
    }
    let masked = Path::new(MASKED).exists();
    if !policy.devices.bluetooth && !masked {
        run("systemctl", &["mask", "--runtime", "--now", BLUETOOTH])?;
    } else if policy.devices.bluetooth && masked {
        run("systemctl", &["unmask", "--runtime", BLUETOOTH])?;
        run("systemctl", &["start", BLUETOOTH])?;
    }
    Ok(())
}
