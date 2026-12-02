//! Programs people download as a single file, which run as them, outside any
//! sandbox, once they say so.

mod allowed;

use std::fs::File;
use std::path::Path;

use goblin::elf::Elf;
use goblin::elf::header::{EM_AARCH64, EM_X86_64, ET_EXEC};

pub use allowed::{allow, allowed, forbid};

/// Libraries only a program that opens windows links to.
const WINDOWING: [&str; 10] = [
    "libgtk-",
    "libgdk-",
    "libQt5Gui",
    "libQt6Gui",
    "libSDL2",
    "libSDL3",
    "libwayland-client",
    "libX11",
    "libxcb",
    "libglfw",
];

const ORIGIN: &str = "user.xdg.origin.url";

pub struct Program {
    /// Whether it opens windows, rather than writing to a terminal.
    pub graphical: bool,
    /// Whether it's built for this computer's processor.
    pub runs_here: bool,
}

fn machine_here() -> u16 {
    match std::env::consts::ARCH {
        "aarch64" => EM_AARCH64,
        _ => EM_X86_64,
    }
}

/// What a program file is, or nothing when it isn't a program that runs on
/// its own, such as a library.
pub fn inspect(path: &Path) -> Option<Program> {
    let file = File::open(path).ok()?;
    let mapped = unsafe { memmap2::Mmap::map(&file) }.ok()?;
    let elf = Elf::parse(&mapped).ok()?;
    if elf.header.e_type != ET_EXEC && elf.interpreter.is_none() {
        return None;
    }
    Some(Program {
        graphical: elf
            .libraries
            .iter()
            .any(|library| WINDOWING.iter().any(|prefix| library.starts_with(prefix))),
        runs_here: elf.header.e_machine == machine_here(),
    })
}

/// The address the browser downloaded the file from, when it kept one.
pub fn origin(path: &Path) -> Option<String> {
    let mut value = vec![0u8; 4096];
    let length = rustix::fs::getxattr(path, ORIGIN, &mut value).ok()?;
    value.truncate(length);
    String::from_utf8(value).ok().filter(|url| !url.is_empty())
}
