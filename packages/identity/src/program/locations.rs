//! Where the system image installs Luft's own programs: Kestrel, its
//! helpers and its Mutter, Luft's services and daemons, and its apps.

use std::path::Path;

const APPS: &str = "/usr/lib/sabine/com.lantharos.";
const PROGRAM_FOLDERS: [&str; 2] = ["/usr/bin", "/usr/libexec"];
const PREFIXES: [&str; 3] = ["kestrel", "luft-", "mutter-"];
const NAMED: [&str; 17] = [
    "changes",
    "crashd",
    "files",
    "installer",
    "luft",
    "neighbor",
    "packager",
    "tandem",
    "portguard",
    "printers",
    "remoted",
    "shield",
    "sushictl",
    "sushid",
    "trustctl",
    "trustd",
    "updater",
];

pub fn is_luft_location(path: &Path) -> bool {
    if path.to_string_lossy().starts_with(APPS) {
        return true;
    }
    let (Some(folder), Some(name)) = (path.parent(), path.file_name()) else {
        return false;
    };
    let name = name.to_string_lossy();
    PROGRAM_FOLDERS
        .iter()
        .any(|program_folder| folder == Path::new(program_folder))
        && (PREFIXES.iter().any(|prefix| name.starts_with(prefix)) || NAMED.contains(&&*name))
}
