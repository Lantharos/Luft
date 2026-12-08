//! Crash reports of Luft's own programs: what one says, how it is kept free
//! of anything that says who sent it, and how the same crash is recognised.
//! See [Crash reports](https://docs.luft.computer/inside/security/crash-reports/).

mod assemble;
mod names;
mod report;
mod scrub;
mod signature;
mod system;

pub use assemble::{Details, program_name, report};
pub use names::PEOPLE;
pub use report::{Body, Crash, Frame, Kind, Report, Sent, Vendor};
pub use scrub::Scrubber;
