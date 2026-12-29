use std::fs::File;
use std::io;

use rustix::fs::{IFlags, ioctl_getflags, ioctl_setflags};
use sushi::scene::firmware::{self, LOADER_VARIABLES, LUFT_VARIABLES};

const VARIABLES: &str = "/sys/firmware/efi/efivars";
const NON_VOLATILE_BOOT_RUNTIME: u32 = 0x7;

fn path(name: &str, vendor: &str) -> String {
    format!("{VARIABLES}/{name}-{vendor}")
}

fn variable(name: &str, vendor: &str) -> Option<Vec<u8>> {
    std::fs::read(path(name, vendor))
        .ok()
        .and_then(|data| data.get(4..).map(<[u8]>::to_vec))
}

pub fn previous_version() -> Option<String> {
    variable("LuftBootPrevious", LUFT_VARIABLES)
        .map(|data| String::from_utf8_lossy(&data).into_owned())
}

pub fn on_trial() -> bool {
    variable("LoaderBootCountPath", LOADER_VARIABLES).is_some()
}

fn started() -> io::Result<String> {
    variable("LoaderEntrySelected", LOADER_VARIABLES)
        .map(|data| firmware::text(&data))
        .filter(|entry| !entry.is_empty())
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::NotFound,
                "the boot menu didn't say what it started",
            )
        })
}

/// The Rescue entry of the version that started, unless this is it.
pub fn rescue() -> Option<String> {
    let started = started().ok()?;
    let version = started
        .rsplit_once('@')
        .map_or(started.as_str(), |(version, _)| version);
    let rescue = format!("{version}@rescue");
    let listed = firmware::texts(&variable("LoaderEntries", LOADER_VARIABLES)?);
    (rescue != started && listed.contains(&rescue)).then_some(rescue)
}

pub fn rescue_next() -> io::Result<()> {
    let rescue = rescue().ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::NotFound,
            "the boot menu has no Rescue for this version",
        )
    })?;
    write(
        "LoaderEntryOneShot",
        LOADER_VARIABLES,
        &firmware::utf16(&rescue),
    )
}

pub fn go_back() -> io::Result<()> {
    write("LuftBootGoBack", LUFT_VARIABLES, started()?.as_bytes())
}

fn write(name: &str, vendor: &str, data: &[u8]) -> io::Result<()> {
    let path = path(name, vendor);
    if let Ok(existing) = File::open(&path) {
        ioctl_setflags(&existing, ioctl_getflags(&existing)? - IFlags::IMMUTABLE)?;
        std::fs::remove_file(&path)?;
    }
    let mut contents = NON_VOLATILE_BOOT_RUNTIME.to_le_bytes().to_vec();
    contents.extend_from_slice(data);
    std::fs::write(path, contents)
}
