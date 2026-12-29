---
title: Cryptography
description: Every algorithm Luft relies on and where, which of them hold against a quantum computer, and what the rest are waiting for.
sidebar:
  order: 1.2
---

In December 2026 the NSA and other US agencies told everyone to move to post-quantum cryptography now, not by 2030, and the reading that followed is that 256-bit elliptic curves (P-256, X25519, Ed25519) should be treated as the weakest thing still in use. Luft follows that wherever the software underneath can: connections and Luft's own signatures are hybrid, and the keys at the root of updates and startup, which can't be post-quantum yet, moved to RSA 3072, RSA 4096 and P-384.

Each row below is marked one of three ways:

- **Post-quantum**: nothing a quantum computer breaks. Symmetric ciphers with 256-bit keys and hashes count, since a quantum computer only halves their strength.
- **Hybrid**: a classical and a post-quantum algorithm together, and an attacker has to break both.
- **Classical**: classical only, with what it's waiting for.

## Starting the computer

| What | Algorithm | Standing |
| --- | --- | --- |
| Shim | RSA 2048, Microsoft's UEFI certificate authority | Classical. Microsoft's and the firmware's to change |
| SushiBoot, startup images and NVIDIA's modules, signed with [Luft's Secure Boot key](/inside/security/keys/#the-secure-boot-key) | RSA 2048 with SHA-256, [moving to RSA 4096](/inside/system/boot/#moving-to-a-new-key) | Classical. Neither UEFI firmware, shim nor the kernel's module loader checks ML-DSA signatures |
| The [TPM policy](/inside/security/keys/#the-tpm-policy-key) behind [trusted startup](/inside/security/encryption/) | RSA 3072 with SHA-256, RSA 2048 on [TPMs that stop there](/inside/security/encryption/#a-tpm-that-cant-check-a-key) | Classical. systemd checks these in the TPM as RSA only, and TPMs with ML-DSA aren't sold yet |
| What the TPM measures | SHA-256 | Post-quantum |
| Every file of the system | SHA-512, through fs-verity and composefs | Post-quantum |

Luft's certificate never reaches the firmware's own key lists: shim checks it, so RSA 4096 doesn't depend on what a computer's firmware can verify.

## Updates and downloads

| What | Algorithm | Standing |
| --- | --- | --- |
| [System images](/inside/security/keys/#system-images) | ECDSA P-384 over SHA-256, in sigstore's format | Classical. podman can't load ML-DSA keys for `sigstoreSigned` until [container-libs#1192](https://github.com/podman-container-tools/container-libs/pull/1192) is out; an ML-DSA signature then becomes a second one every image needs |
| The workflow's own signature on images and parts | ECDSA P-256 certificates from sigstore, recorded in its log | Classical. sigstore's to change, and computers don't rely on it |
| USB sticks, their descriptions and Meet Luft's updates | Ed25519 with ML-DSA-65, both required | Hybrid |
| Apps and extensions from schelf.store | Ed25519 with ML-DSA-65, over SHA-256 of each file | Hybrid |
| An [organization's](/organizations/overview/) enrollment and policy files | Ed25519 with ML-DSA-65 | Hybrid |
| An organization's own image, Secure Boot and TPM policy keys | What `org.sh` makes: a sigstore P-256 key, RSA 2048 | Classical. Follows Luft's own keys |
| Fedora's packages | OpenPGP, Fedora's key | Classical. Fedora's to change |
| Helium | OpenPGP, Ed25519 | Classical. Its publisher's to change |
| Firmware updates | What the LVFS and each vendor sign with | Classical |

## Connections

[Network](/inside/security/network/#encrypted-connections) has the details.

| What | Algorithm | Standing |
| --- | --- | --- |
| HTTPS to Luft's own servers | TLS 1.3 with `X25519MLKEM768` or `SecP256r1MLKEM768`, nothing else | Hybrid for what's sent. Certificates are classical until certificate authorities issue ML-DSA ones |
| HTTPS to everyone else | `X25519MLKEM768` first, then X25519 or a NIST curve for servers without it | Hybrid where the server has it |
| SSH, from and to the computer | `mlkem768x25519-sha256` or `sntrup761x25519-sha512` key exchange, nothing classical | Hybrid |
| The computer's SSH host key | `ssh-mldsa44-ed25519`, ML-DSA-44 with Ed25519, and an Ed25519 one for clients older than OpenSSH 10.6 | Hybrid where the client has it |
| SSH keys in [Luft Keyring](/inside/security/keyring/) | Ed25519, or P-256 kept in the TPM; ML-DSA-44 with Ed25519 as a choice | Classical unless chosen, since GitHub, GitLab and most servers take nothing else. A signature only has to hold while signing in, so a later quantum computer gains nothing from one made today |
| Nearby sharing in Post | TLS with `X25519MLKEM768` first, X25519 for LocalSend apps without it, and ECDSA P-384 certificates pinned by SHA-256 | Hybrid between two Luft computers |
| WireGuard | X25519 and ChaCha20-Poly1305, with an optional preshared key | Classical, unless the preshared key is set, which WireGuard mixes in for exactly this. Settings warns when it's missing |
| OpenVPN and OpenConnect | What the provider's configuration asks for | Depends on the provider |

## Your data

| What | Algorithm | Standing |
| --- | --- | --- |
| [Homes and the computer's private files](/inside/security/encrypting/#account-volumes) | LUKS2 with AES-256-XTS, keys from the password through Argon2id and HKDF-SHA-256 | Post-quantum |
| Other encrypted drives | LUKS2 with AES-256-XTS, passphrases through Argon2id | Post-quantum |
| Recovery keys | 128 random bits as 12 words, through Argon2id | Post-quantum in practice: a quantum search still runs Argon2id 2^64 times |
| Trusted startup's key in the TPM | Sealed under the TPM's P-256 storage key with AES-128, sessions encrypted the same way | Classical. TPM hardware |
| [Luft Keyring](/inside/security/keyring/) | XChaCha20-Poly1305, keys from Argon2id and HKDF-SHA-256 | Post-quantum. Its TPM seal is the TPM's P-256 |
| [Encrypted files](/inside/desktop/encrypted-files/) | age with ML-KEM-768 and X25519 | Hybrid. Sharing to a plain `age1…` recipient is X25519 only |
| Encrypted folders | gocryptfs, AES-256-GCM | Post-quantum |
| Passwords | yescrypt | Post-quantum |

## Signing in

| What | Algorithm | Standing |
| --- | --- | --- |
| [Security keys](/inside/security/sign-in/) | ECDSA P-256, or Ed25519 | Classical. No security key signs with ML-DSA yet |
| Smart cards | RSA, ECDSA P-256 or P-384, whichever the card holds | Classical. The card's to change |
