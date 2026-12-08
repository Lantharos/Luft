mod kernel;

use crate::keys::mok::Enrollment;
use crate::system::firmware::efi::{self, SecureBoot};
use crate::system::firmware::tpm::Tpm;

const LOCKDOWN_MODES: [&str; 2] = ["integrity", "confidentiality"];

pub struct Check {
    pub id: &'static str,
    pub name: &'static str,
    pub missing: Option<String>,
}

pub struct Readiness {
    pub checks: Vec<Check>,
    pub uses_luft_key: bool,
}

pub struct Startup<'a> {
    pub secure_boot: SecureBoot,
    pub tpm: &'a Tpm,
    pub luft_key: Enrollment,
    pub other_keys: usize,
    pub measured: bool,
}

impl Readiness {
    pub fn ready(&self) -> bool {
        self.checks.iter().all(|check| check.missing.is_none())
    }
}

fn firmware(secure_boot: SecureBoot) -> Option<String> {
    let state = match secure_boot {
        SecureBoot::On => return None,
        SecureBoot::Off if efi::shim_checks_off() => "has its checks turned off in shim",
        SecureBoot::Off => "is off in your firmware",
        SecureBoot::Setup => "is in setup mode in your firmware",
        SecureBoot::Unsupported => "this computer doesn't have",
    };
    Some(format!("Anti-cheat needs Secure Boot, which {state}"))
}

fn signed_system(startup: &Startup) -> Option<String> {
    firmware(startup.secure_boot).or_else(|| {
        kernel::unsigned_module_loaded()
            .then(|| "A driver without a signature is loaded".to_owned())
    })
}

fn tpm(tpm: &Tpm) -> Option<String> {
    (!tpm.usable).then(|| tpm.reason.trim_end_matches('.').to_owned())
}

fn other_keys(count: usize) -> Option<String> {
    match count {
        0 => None,
        1 => Some("1 key you added isn't from Luft".to_owned()),
        count => Some(format!("{count} keys you added aren't from Luft")),
    }
}

fn secure_boot(startup: &Startup) -> Option<String> {
    firmware(startup.secure_boot).or_else(|| other_keys(startup.other_keys))
}

fn measured(startup: &Startup) -> Option<String> {
    if !kernel::measurements_logged() {
        Some("The firmware didn't record how the computer started".to_owned())
    } else if startup.measured {
        None
    } else if startup.luft_key != Enrollment::Enrolled {
        Some("Luft's Secure Boot key isn't added yet".to_owned())
    } else {
        Some("This startup didn't come through Luft's boot menu".to_owned())
    }
}

fn iommu() -> Option<&'static str> {
    if !kernel::iommu_present() {
        Some("The IOMMU (VT-d or AMD-Vi) is off in your firmware")
    } else if kernel::iommu_passthrough() {
        Some("Devices can bypass the IOMMU")
    } else {
        None
    }
}

fn lockdown(secure_boot: SecureBoot) -> Option<&'static str> {
    if secure_boot != SecureBoot::On {
        return Some("Kernel lockdown is only on with Secure Boot");
    }
    let explicit =
        kernel::argument("lockdown").is_some_and(|mode| LOCKDOWN_MODES.contains(&mode.as_str()));
    let active = kernel::lockdown().is_some_and(|mode| LOCKDOWN_MODES.contains(&mode.as_str()));
    (!explicit || !active).then_some("Kernel lockdown isn't turned on at startup")
}

fn kexec() -> Option<&'static str> {
    let explicit = kernel::argument("sysctl.kernel.kexec_load_disabled").as_deref() == Some("1");
    (!explicit || !kernel::kexec_disabled())
        .then_some("Another kernel can be started without restarting")
}

fn bpf() -> Option<&'static str> {
    (!kernel::security_modules()
        .iter()
        .any(|module| module == "bpf"))
    .then_some("The BPF security module isn't active")
}

#[derive(Clone, Copy)]
enum Requirement {
    SignedSystem,
    Tpm,
    SecureBoot,
    MeasuredStartup,
    Iommu,
    Lockdown,
    Kexec,
    BpfLsm,
}

impl Requirement {
    const ALL: [Self; 8] = [
        Self::SignedSystem,
        Self::Tpm,
        Self::SecureBoot,
        Self::MeasuredStartup,
        Self::Iommu,
        Self::Lockdown,
        Self::Kexec,
        Self::BpfLsm,
    ];

    fn id(self) -> &'static str {
        match self {
            Self::SignedSystem => "signed-system",
            Self::Tpm => "tpm",
            Self::SecureBoot => "secure-boot",
            Self::MeasuredStartup => "measured-startup",
            Self::Iommu => "iommu",
            Self::Lockdown => "lockdown",
            Self::Kexec => "kexec",
            Self::BpfLsm => "bpf-lsm",
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::SignedSystem => "Signed system and drivers",
            Self::Tpm => "TPM 2.0",
            Self::SecureBoot => "Secure Boot without other keys",
            Self::MeasuredStartup => "Measured startup",
            Self::Iommu => "IOMMU without passthrough",
            Self::Lockdown => "Kernel lockdown",
            Self::Kexec => "kexec turned off",
            Self::BpfLsm => "BPF security module",
        }
    }

    fn with_id(id: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|requirement| requirement.id() == id)
    }

    fn check(self, missing: Option<impl Into<String>>) -> Check {
        Check {
            id: self.id(),
            name: self.name(),
            missing: missing.map(Into::into),
        }
    }
}

pub fn readiness(startup: &Startup) -> Readiness {
    Readiness {
        checks: vec![
            Requirement::SignedSystem.check(signed_system(startup)),
            Requirement::Tpm.check(tpm(startup.tpm)),
            Requirement::SecureBoot.check(secure_boot(startup)),
            Requirement::MeasuredStartup.check(measured(startup)),
            Requirement::Iommu.check(iommu()),
            Requirement::Lockdown.check(lockdown(startup.secure_boot)),
            Requirement::Kexec.check(kexec()),
            Requirement::BpfLsm.check(bpf()),
        ],
        uses_luft_key: startup.luft_key == Enrollment::Enrolled,
    }
}

/// The checks as trustd reported them: id, whether it's met, and what's missing.
pub fn reported(checks: Vec<(String, bool, String)>, uses_luft_key: bool) -> Readiness {
    Readiness {
        checks: checks
            .into_iter()
            .filter_map(|(id, met, missing)| {
                Some(Requirement::with_id(&id)?.check((!met).then_some(missing)))
            })
            .collect(),
        uses_luft_key,
    }
}
