use std::ffi::{CStr, CString, c_char, c_int, c_ulong, c_void};
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::ptr;

use anyhow::{Result, ensure};
use zeroize::Zeroizing;

use super::{Account, PRIVATE, Secret, paths};
use crate::disk::home;
use luft_identity::accounts::database;

#[link(name = "crypt")]
unsafe extern "C" {
    fn crypt_gensalt_rn(
        prefix: *const c_char,
        count: c_ulong,
        random: *const c_char,
        length: c_int,
        output: *mut c_char,
        size: c_int,
    ) -> *mut c_char;
    fn crypt_ra(
        password: *const c_char,
        setting: *const c_char,
        data: *mut *mut c_void,
        size: *mut c_int,
    ) -> *mut c_char;
}

fn hash(password: &Secret, setting: &CStr) -> Result<Secret> {
    let input = Zeroizing::new(CString::new(password.bytes())?.into_bytes_with_nul());
    let mut data = ptr::null_mut();
    let mut size = 0;
    let result = unsafe {
        crypt_ra(
            input.as_ptr().cast(),
            setting.as_ptr(),
            &mut data,
            &mut size,
        )
    };
    let output = (!result.is_null())
        .then(|| Secret::new(unsafe { CStr::from_ptr(result) }.to_bytes().to_vec()));
    if !data.is_null() {
        unsafe {
            libc::explicit_bzero(data, size as usize);
            libc::free(data);
        }
    }
    output.ok_or_else(|| anyhow::anyhow!("Password verification unavailable"))
}

pub(super) fn generate(password: &Secret) -> Result<Secret> {
    let mut salt = [0; 192];
    let setting = unsafe {
        crypt_gensalt_rn(
            c"$y$".as_ptr(),
            0,
            ptr::null(),
            0,
            salt.as_mut_ptr(),
            salt.len() as c_int,
        )
    };
    ensure!(!setting.is_null(), "Password salt unavailable");
    hash(password, unsafe { CStr::from_ptr(setting) })
}

impl Account {
    pub(in crate::disk::login) fn verifier(&self) -> PathBuf {
        Path::new(PRIVATE).join(format!("{}.password", self.id))
    }

    pub(in crate::disk::login) fn verify_password(&self, password: &Secret) -> Result<bool> {
        let stored = Secret::new(fs::read(self.verifier())?);
        let setting = Zeroizing::new(CString::new(stored.bytes())?.into_bytes_with_nul());
        let actual = hash(password, CStr::from_bytes_with_nul(&setting)?)?;
        Ok(constant_time_eq::constant_time_eq(
            actual.bytes(),
            stored.bytes(),
        ))
    }

    pub(super) fn store_password(&self, verifier: &Secret) -> Result<()> {
        paths::write_private(&self.verifier(), verifier.bytes())?;
        File::open(PRIVATE)?.sync_all()?;
        Ok(())
    }

    pub(in crate::disk::login) fn provision_password(
        &self,
        password: Option<&Secret>,
    ) -> Result<()> {
        let verifier = if let Some(password) = password {
            generate(password)?
        } else {
            let shadow = database(
                Path::new(home::STATE).join(".luft-import").as_path(),
                "shadow",
            )?;
            let mut hashes = shadow.lines().filter_map(|line| {
                let (name, rest) = line.split_once(':')?;
                (name == self.user)
                    .then(|| rest.split(':').next())
                    .flatten()
            });
            let Some(hash) = hashes.next() else {
                anyhow::bail!("Missing imported password")
            };
            ensure!(
                hash.starts_with('$') && hashes.next().is_none(),
                "Invalid imported password"
            );
            Secret::from(hash)
        };
        self.store_password(&verifier)
    }
}
