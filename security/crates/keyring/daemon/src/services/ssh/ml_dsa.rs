//! ML-DSA-44 through aws-lc. Composite signatures sign with a context string,
//! which aws-lc-rs's signing keys leave empty, so signing goes to aws-lc itself.

use std::ptr::{null, null_mut};

use aws_lc_rs::signature::{KeyPair, ML_DSA_44_SIGNING, PqdsaKeyPair};
use aws_lc_sys::{
    EVP_DigestSign, EVP_DigestSignInit, EVP_MD_CTX, EVP_MD_CTX_free, EVP_MD_CTX_new, EVP_PKEY,
    EVP_PKEY_CTX_set1_signature_context_string, EVP_PKEY_free, EVP_PKEY_pqdsa_new_raw_private_key,
    NID_MLDSA44,
};

pub const SEED: usize = 32;
pub const SIGNATURE: usize = 2420;

pub fn public(seed: &[u8; SEED]) -> Vec<u8> {
    PqdsaKeyPair::from_seed(&ML_DSA_44_SIGNING, seed)
        .expect("every 32 bytes are an ML-DSA seed")
        .public_key()
        .as_ref()
        .to_vec()
}

struct Key(*mut EVP_PKEY);

impl Drop for Key {
    fn drop(&mut self) {
        unsafe { EVP_PKEY_free(self.0) }
    }
}

struct Signing(*mut EVP_MD_CTX);

impl Drop for Signing {
    fn drop(&mut self) {
        unsafe { EVP_MD_CTX_free(self.0) }
    }
}

pub fn sign(seed: &[u8; SEED], message: &[u8], context: &[u8]) -> Option<Vec<u8>> {
    let key = Key(unsafe { EVP_PKEY_pqdsa_new_raw_private_key(NID_MLDSA44, seed.as_ptr(), SEED) });
    let signing = Signing(unsafe { EVP_MD_CTX_new() });
    if key.0.is_null() || signing.0.is_null() {
        return None;
    }
    let mut settings = null_mut();
    let mut signature = vec![0; SIGNATURE];
    let mut length = SIGNATURE;
    let signed = unsafe {
        EVP_DigestSignInit(signing.0, &mut settings, null(), null_mut(), key.0) == 1
            && EVP_PKEY_CTX_set1_signature_context_string(settings, context.as_ptr(), context.len())
                == 1
            && EVP_DigestSign(
                signing.0,
                signature.as_mut_ptr(),
                &mut length,
                message.as_ptr(),
                message.len(),
            ) == 1
    };
    (signed && length == SIGNATURE).then_some(signature)
}

#[cfg(test)]
pub fn verifies(public: &[u8], message: &[u8], context: &[u8], signature: &[u8]) -> bool {
    use aws_lc_sys::{EVP_DigestVerify, EVP_DigestVerifyInit, EVP_PKEY_pqdsa_new_raw_public_key};

    let key = Key(unsafe {
        EVP_PKEY_pqdsa_new_raw_public_key(NID_MLDSA44, public.as_ptr(), public.len())
    });
    let verifying = Signing(unsafe { EVP_MD_CTX_new() });
    let mut settings = null_mut();
    unsafe {
        EVP_DigestVerifyInit(verifying.0, &mut settings, null(), null_mut(), key.0) == 1
            && EVP_PKEY_CTX_set1_signature_context_string(settings, context.as_ptr(), context.len())
                == 1
            && EVP_DigestVerify(
                verifying.0,
                signature.as_ptr(),
                signature.len(),
                message.as_ptr(),
                message.len(),
            ) == 1
    }
}
