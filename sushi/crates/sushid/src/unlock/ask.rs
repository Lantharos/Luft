use std::path::Path;

use sushi::ipc::password::Request;
use sushi::luks::{self, Unlocking};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Accepts {
    RecoveryKey,
    RecoveryKeyOrPassphrase,
    Passphrase,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ask {
    name: Option<String>,
    accepts: Accepts,
}

pub struct Copy {
    pub title: String,
    pub placeholder: &'static str,
    pub rejected: &'static str,
}

fn disk_name(message: &str) -> Option<String> {
    message
        .split_once("for disk ")
        .map(|(_, rest)| {
            rest.split(" (")
                .next()
                .unwrap_or(rest)
                .trim_end_matches(':')
                .trim()
        })
        .filter(|disk| !disk.is_empty() && !disk.starts_with("luks-"))
        .map(str::to_owned)
}

fn accepts(unlocking: &Unlocking) -> Accepts {
    match (unlocking.recovery_key, unlocking.passphrase) {
        (true, false) => Accepts::RecoveryKey,
        (true, true) => Accepts::RecoveryKeyOrPassphrase,
        _ => Accepts::Passphrase,
    }
}

impl Ask {
    pub fn of(request: &Request) -> Self {
        Self {
            name: disk_name(&request.message),
            accepts: request
                .id
                .strip_prefix("cryptsetup:")
                .and_then(|device| luks::unlocking(Path::new(device)))
                .as_ref()
                .map_or(Accepts::Passphrase, accepts),
        }
    }

    pub fn accepts_recovery_key(&self) -> bool {
        self.accepts != Accepts::Passphrase
    }

    pub fn wants_only_a_recovery_key(&self) -> bool {
        self.accepts == Accepts::RecoveryKey
    }

    pub fn copy(&self) -> Copy {
        let unlock = || {
            self.name
                .as_ref()
                .map_or("Unlock an encrypted drive".to_owned(), |name| {
                    format!("Unlock {name}")
                })
        };
        match self.accepts {
            Accepts::RecoveryKey => Copy {
                title: "Enter your recovery key".to_owned(),
                placeholder: "Recovery key",
                rejected: "That didn't unlock the disk. Try again.",
            },
            Accepts::RecoveryKeyOrPassphrase => Copy {
                title: unlock(),
                placeholder: "Recovery key or passphrase",
                rejected: "That didn't unlock the disk. Try again.",
            },
            Accepts::Passphrase => Copy {
                title: unlock(),
                placeholder: "Passphrase",
                rejected: "That passphrase didn't work. Try again.",
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::disk_name;

    #[test]
    fn names_the_disk_being_unlocked() {
        assert_eq!(
            disk_name("Please enter passphrase for disk Samsung SSD 980 (luks-2f9b):").as_deref(),
            Some("Samsung SSD 980")
        );
        assert_eq!(disk_name("Enter the recovery key"), None);
        assert_eq!(
            disk_name("Please enter passphrase for disk luks-77e43f8a:"),
            None
        );
    }
}
