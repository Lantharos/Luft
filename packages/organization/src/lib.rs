mod code;
mod computer;
mod document;
#[cfg(feature = "fetch")]
mod fetch;
mod membership;
mod signed;

use std::fmt;
use std::io;

use luft_i18n::{Localizer, localizer, t};

pub use code::address;
pub use computer::computer;
pub use document::{Computer, Document, Enrollment, Release};
#[cfg(feature = "fetch")]
pub use fetch::fetch;
pub use membership::{Membership, Root, Updated};
pub use signed::{Key, PublicKey};

pub static L10N: Localizer = localizer!("locales", ["organization"]);

/// An organization's own Luft carries its enrollment file here and joins at its first start.
pub const IMAGE_ENROLLMENT: &str = "/usr/share/luft/enrollment.toml";
/// What an organization's USB stick holds, at the top of a drive.
pub const STICK_ENROLLMENT: &str = "luft-enrollment.toml";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    Unsigned,
    Tampered,
    Unreadable(String),
    NotEnrollment,
    NotRelease,
    Policy(Vec<String>),
    Unnamed,
    Address(String),
    OtherOrganization(String),
    OtherKey(String),
    Older,
    NotMember,
    OtherComputer,
    Code,
    Unreachable(String),
    Io(String),
}

impl fmt::Display for Error {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let text = match self {
            Self::Unsigned => t!(L10N, "luft-organization-unsigned"),
            Self::Tampered => t!(L10N, "luft-organization-tampered"),
            Self::Unreadable(problem) => {
                t!(L10N, "luft-organization-unreadable", problem = problem)
            }
            Self::NotEnrollment => t!(L10N, "luft-organization-not-enrollment"),
            Self::NotRelease => t!(L10N, "luft-organization-not-release"),
            Self::Policy(problems) => t!(
                L10N,
                "luft-organization-policy-mistakes",
                problems = problems.join("; ")
            ),
            Self::Unnamed => t!(L10N, "luft-organization-unnamed"),
            Self::Address(address) => t!(L10N, "luft-organization-address", address = address),
            Self::OtherOrganization(name) => {
                t!(L10N, "luft-organization-other-organization", name = name)
            }
            Self::OtherKey(name) => t!(L10N, "luft-organization-other-key", name = name),
            Self::Older => t!(L10N, "luft-organization-older"),
            Self::NotMember => t!(L10N, "luft-organization-not-member"),
            Self::OtherComputer => t!(L10N, "luft-organization-other-computer"),
            Self::Code => t!(L10N, "luft-organization-code"),
            Self::Unreachable(problem) => {
                t!(L10N, "luft-organization-unreachable", problem = problem)
            }
            Self::Io(problem) => problem.clone(),
        };
        formatter.write_str(&text)
    }
}

impl std::error::Error for Error {}

impl From<io::Error> for Error {
    fn from(error: io::Error) -> Self {
        Self::Io(error.to_string())
    }
}
