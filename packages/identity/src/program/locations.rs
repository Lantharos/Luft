//! Where the system image installs Luft's own programs: Kestrel and its
//! helpers, the parts of Roof, Luft's services and daemons, and its apps.

use std::path::Path;

const APPS: [&str; 2] = [
    "/usr/lib/luft/apps/com.lantharos.",
    "/usr/lib/sabine/com.lantharos.",
];
const ROOF: &str = "/usr/libexec/roof";
const PROGRAM_FOLDERS: [&str; 2] = ["/usr/bin", "/usr/libexec"];
const PREFIXES: [&str; 2] = ["kestrel", "luft-"];
const NAMED: [&str; 21] = [
    "appguard",
    "changes",
    "crashd",
    "files",
    "installer",
    "locksmith",
    "luft",
    "neighbor",
    "packager",
    "portguard",
    "portguard-early",
    "printers",
    "remoted",
    "schelf",
    "shield",
    "sushictl",
    "sushid",
    "tandem",
    "trustctl",
    "trustd",
    "updater",
];

pub fn is_luft_location(path: &Path) -> bool {
    let named = path.to_string_lossy();
    if APPS.iter().any(|apps| named.starts_with(apps)) {
        return true;
    }
    let (Some(folder), Some(name)) = (path.parent(), path.file_name()) else {
        return false;
    };
    if folder == Path::new(ROOF) {
        return true;
    }
    let name = name.to_string_lossy();
    PROGRAM_FOLDERS
        .iter()
        .any(|program_folder| folder == Path::new(program_folder))
        && (PREFIXES.iter().any(|prefix| name.starts_with(prefix)) || NAMED.contains(&&*name))
}
