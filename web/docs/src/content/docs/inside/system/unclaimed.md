---
title: Computers waiting for their owner
description: How Luft is installed without an account, how the owner takes the computer over, and how erasing works.
sidebar:
  order: 11.5
---

Installing [for someone else](/start/for-someone-else/) and [erasing](/system/erase/) both leave a computer *unclaimed*: Luft is installed, the data partition is empty, nobody has an account, and the first start belongs to whoever owns it. trustd (`security/crates/trust/src/disk/unclaimed`) keeps that state and the installer service (`apps/system/setup/installer`) runs setup on it.

## The state

The folder `luft-unclaimed` at the top of Luft's file system makes a computer unclaimed. Its file `waiting` says whom the computer waits for, and `kept` holds the few settings whoever installed it chose: language, keyboard, time zone, computer name, and the organization it joined. The startup image repeats `waiting` in `/run/trustd/unclaimed` for the system it starts, and the installer reports it as its `Phase`:

| Phase | `waiting` | Setup shows |
| --- | --- | --- |
| `handover` | `installer` | Secure Boot's code again if the blue screen was missed, then **Ready for its owner** |
| `unclaimed` | `owner` | The welcome, language, network and account |

After that comes `first-boot`, as after [any install](/inside/system/installing/#the-first-start).

## Every start is the first

While `waiting` exists, `trustd-unclaimed.service` runs in the startup image before anything uses the system's files (`trustctl system-disk renew`):

1. If the data partition holds a volume, its keys are destroyed (below).
2. `luft-accounts`, which says that people have encrypted homes, is removed.
3. `/etc` and `/var` are emptied and copied again from the signed image, and the settings in `kept` are put back.
4. Everything the owner's encrypted storage will hold later, such as Wi-Fi networks, Bluetooth devices and the journal, is kept in memory for this start, and hibernation and core dumps are off.

Nothing carries over from one start to the next, so an interrupted erase, a takeover that stopped partway and files someone planted on the drive all end the same way. It also gives a drive copied onto other computers a new machine ID and new SSH host keys on each. The system partition isn't encrypted here, as it isn't once there's an owner, and there's nothing personal on it.

`trustd-protect.service` needs this step and refuses to go on when `waiting` exists and it didn't run.

`installer-unclaimed.service` then makes `luft-setup`, a system account without a password, and has the login screen start `luft-session --setup-only` as it: setup mode and nothing after it, so the session ends instead of opening a desktop if setup ever stops. A polkit rule lets the account do what setup needs, which is why it only exists in this state. The installer answers its setup calls only then, and a kiosk in the policy waits until there's an owner.

**Ready for its owner** calls `LeaveToOwner` as soon as it shows, which has `trustctl system-disk leave-to-owner` keep the settings as they are now and write `owner`.

## Taking over

When the owner continues from their account, setup calls the installer's `Claim` with the settings, the account and, if they made one, the recovery key. It's the last part of [an install](/inside/system/installing/), run on the installed system. The installer:

1. mounts the running version from the drive a second time, below what this start keeps in memory,
2. writes the language, keyboard, time zone and computer name,
3. has trustd encrypt the data partition and make the owner's home there, with the password and the recovery key,
4. adds the Wi-Fi networks joined during setup to the encrypted storage, writes `first-boot` and removes `luft-setup`,
5. removes `luft-unclaimed` once everything is on the drive, and restarts.

The owner then signs in with their password, and setup goes on with fingerprints and the last screen. Until step 5, a power cut means the next start begins from an unclaimed computer again. When an error stops it, the owner can try again right away: trustd first destroys what the last try left on the data partition.

## Erasing

Deleting files leaves them on the drive. Everything people keep is in the data partition, encrypted with keys that are only in the headers there, so destroying the headers is enough, and takes as long on a big drive as on a small one.

`Erase` on the installer, behind `com.lantharos.installer.erase` and an administrator's password, has `trustctl system-disk erase` remove the version before the running one and any that waits for a restart, whose settings are the old owner's, and write `waiting` with `owner` and nothing in `kept`. It asks fingerprint readers to forget the fingerprints they store themselves, and restarts. trustd refuses while Disks is still decrypting a drive whose only key is on this computer, and on a computer without [encrypted homes](/inside/security/encrypting/#account-volumes).

The next start is one of an unclaimed computer, whose first step finds a volume on the data partition. It says **Erasing this computer** on the splash and overwrites the first 32 MiB, which hold both copies of the volume's header and every keyslot, then tells the drive to discard the rest. The first block, which says that there's a volume, goes last, once the keys are gone for certain, so a power cut before that starts the same step again. Homes are images inside this volume with headers of their own, which can't be found without its key.

Luft's key in shim, the startup files on the EFI system partition and other systems aren't touched.
