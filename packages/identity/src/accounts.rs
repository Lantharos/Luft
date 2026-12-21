use std::fs::File;
use std::io::{self, Read};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::Path;

use zeroize::Zeroizing;

pub fn database(etc: &Path, name: &str) -> io::Result<Zeroizing<String>> {
    if !matches!(name, "passwd" | "group" | "shadow" | "gshadow") || etc.canonicalize()? != etc {
        return Err(io::Error::other("Unexpected account database path"));
    }
    let mut file = File::options()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(etc.join(name))?;
    let info = file.metadata()?;
    let forbidden = match name {
        "shadow" | "gshadow" => 0o027,
        _ => 0o022,
    };
    if !info.is_file() || info.uid() != 0 || info.nlink() != 1 || info.mode() & forbidden != 0 {
        return Err(io::Error::other(format!("Unexpected {name} database")));
    }
    let mut data = Zeroizing::new(String::new());
    file.read_to_string(&mut data)?;
    Ok(data)
}
