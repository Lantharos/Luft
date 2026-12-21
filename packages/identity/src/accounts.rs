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
    if !info.is_file() || info.uid() != 0 || info.nlink() != 1 || info.mode() & 0o022 != 0 {
        return Err(io::Error::other(format!("Unexpected {name} database")));
    }
    let mut data = Zeroizing::new(String::new());
    file.read_to_string(&mut data)?;
    Ok(data)
}
