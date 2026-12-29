---
title: Trusted startup and the TPM
description: When the TPM opens Luft's encrypted storage, what the recovery key is, and how older startup images and weaker keys are cut off.
sidebar:
  order: 2
---

Everyone's homes and the computer's private files are on [encrypted volumes](/inside/security/encrypting/#account-volumes) that open with a password. [Trusted startup](/inside/security/encrypting/#requiring-trusted-startup) adds the TPM: the machine volume, which holds the homes, then opens only when the computer started a Luft-signed startup image with Secure Boot on, or with someone's recovery key. The password still opens the home inside it. [Security](/system/security/#trusted-startup) covers turning it on and what people see. trustd does all of it, and `trustctl` is its command line.

## When the TPM unlocks

The TPM releases the machine volume's key only when two measurements match:

| PCR | Measures | Changes when |
| --- | --- | --- |
| 7 | Secure Boot's state and the certificates that vouched for what started | Secure Boot is turned off, its keys or the forbidden list change, or something else starts |
| 11 | The startup image, through a policy signed by Luft's [policy key](/inside/security/keys/#the-tpm-policy-key) | Never for a Luft-signed image. The policy only covers the initramfs, so the running system can't release the key |

Updates to Luft and ordinary firmware updates change neither, so signing in keeps taking only a password.

The TPM only unlocks while Secure Boot is on, and shim's own switch counts: after `mokutil --disable-validation` the firmware still reports Secure Boot as on while shim checks nothing, so trustd reads `MokSBStateRT` and treats that as off. With Secure Boot off, anything can start the computer and measure itself as Luft, so PCR 7 and 11 prove nothing. Trusted startup can't be turned on then, and where it's already on, signing in asks for a recovery key until Secure Boot is back.

When a new forbidden list or new keys reach the firmware while Luft runs, as Settings and fwupd install them, trustd works out from the TPM's event log what PCR 7 the next start will measure and seals the key to that as the computer shuts down. It can because it keeps the key of a machine slot in memory from the first sign-in until the restart, readable only by root. It never does this when the forbidden list lost entries, since removing revocations is what an attacker would do. It does the same before Luft's [next Secure Boot key](/inside/system/boot/#moving-to-a-new-key) is added on the blue screen, and when it replaces SushiBoot with one signed by other keys, with a second set of TPM tokens beside the ones in use, so the volume opens whichever way the next start goes.

When PCR 7 changes any other way, or nobody signed in before the computer restarted into a change, the volume stays closed. Monument then asks each person for their recovery key and their password, at every start, until an administrator chooses **Trust this startup** in Settings with their own recovery key. That seals the key to how the computer started this time, so it needs Secure Boot on and Luft's signed startup, like turning trusted startup on does.

[Luft without its key](/inside/system/boot/#before-lufts-key-is-trusted) starts through Fedora's GRUB, which has no signed startup image for PCR 11. The TPM never opens the volume there, and trusted startup can't be turned on.

## The recovery key

A recovery key is 12 words from the BIP39 English list: 128 random bits from the kernel plus a 4-bit checksum. The list is English in every language and plain a to z. Every word is unique in its first four letters, so four letters are enough and Monument completes the rest, and the checksum catches a wrong word before anything tries the volume.

Each person has a key of their own, optional until trusted startup or an [organization](/organizations/policy/#requiring-trusted-startup) asks for one. trustd keeps no copy of it, so nobody can look a key up later, only replace it. [Encrypted homes and drives](/inside/security/encrypting/#managing-a-personal-recovery-key) has what it opens and how it's replaced. An encrypted [drive](/inside/security/encrypting/#other-drives) has one too, in the same 12 words, which are that keyslot's passphrase in lower case with single spaces.

Wherever a new recovery key is shown, in Install Luft, Settings and Disks, the next step waits until the key was kept: saved to a USB drive or a file, printed, or written down. For a person's key, three words picked at random have to be typed back whichever way it was kept.

## Files beside the startup image

systemd's stub hands the startup image whatever lies next to it on the startup partition: credentials, and system and configuration extensions. That partition isn't encrypted, and the stub measures those files into PCR 12 and 13, which the volume's token isn't bound to. Luft puts nothing there, so when anything arrives, `luft-added-files.service` in the startup image extends PCR 11 and 15 before the volume is opened. The TPM then releases neither the volume's key nor the keyring's, and signing in asks for a recovery key.

Hibernation is off: the kernel is locked down and the startup image has no resume support, so nothing unencrypted is written out when the computer sleeps. Swap files live on the machine volume, and until it's open Luft only swaps to compressed memory, as [Memory and swap](/inside/system/memory/#swap) explains.

## Older signed startup images

The policy key's signature never expires, so an older Luft image that was signed once still opens the volume if someone starts it from the EFI system partition. Going back to the version before an update depends on exactly that, so an old image has to keep working for one step back, and only then stop.

systemd-pcrlock could limit PCR 11 to the installed images, but every update would rewrite a policy stored in the TPM, and one that doesn't match what starts asks everyone for their recovery key. A version counter in the TPM isn't something systemd's TPM token can check. So the policy key has generations. For each of the two versions on the computer, the volume has a TPM token for the newest generation that version is signed with:

1. A release that has to cut older images off, or that moves to a stronger key, is signed with the old and a new policy key, and starts through the old key's token.
2. At its first start, trustd adds a token for the new key and keeps the old one, so going back to the version before, signed with the old key only, still works.
3. Once the running version and the one it replaced are both signed with the new key, trustd removes the old key's token and remembers that key as retired, so nothing signed with it alone opens the volume again, whether or not later releases still carry its signature.

Turning trusted startup on adds a token for the newest generation only.

trustd keeps which keyslot belongs to which generation, and which generations the last two versions were signed with, in `startup/tpm-generations.json` on the machine volume, telling versions apart by the `composefs=` digest on their command line. A computer that skipped the release signed with both keys only has a token for the old one, so signing in asks for recovery keys during that one start, and trustd then links the TPM for the new key.

Luft's images are signed with the second and the third policy key, the third being RSA 3072 where the second is RSA 2048. Images up to Nightly 26 carry the first key only, Nightly 27 the first and second, and the nightlies between it and the third key the second only.

### A TPM that can't check a key

A TPM checks a policy signature itself, so it has to support the key's size, and many TPMs stop at RSA 2048. trustd asks the TPM with `TPM2_TestParms` before it links a generation, and leaves out the ones it can't check. Such a computer keeps going by the second key for as long as images carry its signature, `trustctl status` names the key the TPM can't check, and trustd writes the same to the journal at every start. On a computer whose TPM takes RSA 3072, the second key is retired one update after the first image signed with both, and from then on a forged signature by the weaker key opens nothing.

An image signed only with keys the TPM can't check doesn't open the volume there, so trusted startup asks for recovery keys at every start. So the second key's signature stays on Luft's images while computers with such TPMs are in use.

A new generation needs its public half in `os/image/keys/pcr`, its private half as the `LUFT_PCR_KEY_<generation>` secret passed to the signing keys action, and its number in `PCR_GENERATIONS` in `os/versions.env`.
