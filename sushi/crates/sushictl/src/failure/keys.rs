use std::path::Path;
use std::{fs, io};

const KEYCTL_CLEAR: libc::c_long = 7;
const KEY_SPEC_USER_KEYRING: libc::c_long = -4;
const CREDENTIALS: [&str; 2] = ["/run/trustd/fingerprints", "/run/trustd/startup-keys"];
const TRUSTED_STARTUP: &str = "/run/trustd/trusted-startup";
const SIGNED_IN: &str = "/run/trustd/signed-in";

fn unless_missing(result: io::Result<()>) -> io::Result<()> {
    match result {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

pub fn someone_signed_in() -> bool {
    Path::new(SIGNED_IN).exists()
}

pub fn forget_credentials() -> io::Result<()> {
    CREDENTIALS.into_iter().try_for_each(|folder| {
        unless_missing(
            fs::read_dir(folder)
                .and_then(|mut keys| keys.try_for_each(|key| fs::remove_file(key?.path()))),
        )
    })
}

pub fn forget_all() -> io::Result<()> {
    forget_credentials()?;
    unless_missing(fs::remove_file(TRUSTED_STARTUP))?;
    let cleared = unsafe { libc::syscall(libc::SYS_keyctl, KEYCTL_CLEAR, KEY_SPEC_USER_KEYRING) };
    if cleared == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}
