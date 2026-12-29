use std::{fs, io};

const KEYCTL_CLEAR: libc::c_long = 7;
const KEY_SPEC_USER_KEYRING: libc::c_long = -4;
const FINGERPRINT_KEYS: &str = "/run/trustd/fingerprints";

fn forget_fingerprint_keys() -> io::Result<()> {
    match fs::read_dir(FINGERPRINT_KEYS) {
        Ok(mut keys) => keys.try_for_each(|key| fs::remove_file(key?.path())),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

pub fn forget_all() -> io::Result<()> {
    forget_fingerprint_keys()?;
    let cleared = unsafe { libc::syscall(libc::SYS_keyctl, KEYCTL_CLEAR, KEY_SPEC_USER_KEYRING) };
    if cleared == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}
