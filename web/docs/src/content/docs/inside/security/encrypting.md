---
title: Encrypted homes and drives
description: How each person's home and the computer's private files are encrypted, how signing in opens them, and how other drives are encrypted.
sidebar:
  order: 2.5
---

Luft itself isn't encrypted: it's the same signed image on every computer, and the login screen starts from it. What people and the computer keep is encrypted on the partition after it. Signing in opens the shared machine volume there and one private home.

## Encrypting while installing

On a whole drive, in free space or alongside Windows, the installer creates the public Btrfs partition after the startup partitions and puts the LUKS2 data partition last. The installer registers the owner, provisions both volumes with the account password and an optional personal recovery key, and opens the home before copying files. It closes both volumes before restart. The first sign-in uses the account password and opens setup.

On a computer installed for someone else, the data partition stays empty until its owner sets it up, and is made for them then ([Computers waiting for their owner](/inside/system/unclaimed/)).

## Account volumes

An account has a UUID independent of its name and numeric user ID. A `luft-account` token in each LUKS2 header associates the UUID with its password slot. The UUID and slot number are public. Opening a slot proves access to that volume. PAM still has to authorize a desktop session.

Machine storage contains the system packages and a root-only `homes` directory. Each home is a sparse LUKS2 image with its own volume key, Btrfs file system and optional recovery key. Without a key, installation generates no phrase and allocates no recovery slots. If the owner chooses recovery, they keep one 12-word phrase. Trustd derives a separate credential for that account’s slot on the shared volume. The phrase also opens that person’s home. It cannot recover another person’s home. For storage, trustd processes the password once with Argon2id v1.3, using 256 MiB, three passes, four lanes and the random account UUID as salt. HKDF-SHA256 derives separate 32-byte keys for machine and home storage. Only these derived keys go into the account slots, which use PBKDF2-SHA256 with 1,000 iterations. The local PAM password check and Keyring are independent of this operation. Entering the password directly into cryptsetup will not open an account slot.

Machine storage and homes are compressed with zstd at level 1 and don’t record when files were last read. A home’s image has neither copy-on-write nor checksums of its own, because the file system inside it has both, and the image is read and written with direct I/O, so what’s in a home is kept in memory once and not a second time as part of its image.

`trustctl encryption open-session` reads the password once and mounts the machine volume under `/run/trustd/machine` and the requested home under `/run/trustd/homes`. If the first home fails to open, it closes the machine volume again. After the last session using a home ends, `close-session` releases that home. Other accounts can keep using the shared volume.

A program outside the session, such as a container with a folder from the home, can still hold it when the last session ends. The home then leaves the system’s mounts at once, and its encrypted device closes as soon as nothing uses it. If the person signs in again before that, trustd checks their password against the image and mounts the same device.

### Sharing the free space

Homes and the system’s own data share the machine volume. A home image has the size of the whole volume but only takes up what is stored in it, so its file system is what decides how much a person can still save. While a home is open, `trustd-space.service` keeps that file system as large as what the home stores plus its share of the space left on the volume. Homes that are open at the same time get equal shares, and a closed home leaves its share to the others. 4 GiB stay free for the system. On a volume under 64 GiB, it’s a sixteenth of it.

What an app or the low space warning reads as free is therefore space that exists. When a home gets smaller, blocks past its new end move first, one Btrfs chunk at a time with pauses in between, so signing in and unlocking the screen never wait for all of them. The service sleeps until a home is opened or closed or swap grows, and otherwise looks again after 10 seconds to 5 minutes, sooner the less space is left. Space that a deleted swap file gives back reaches the homes at that next look. The same service has Btrfs [pack half-empty chunks together](/inside/system/storage/) on the machine volume and in open homes.

### Registering a home

Install Luft runs `trustctl encryption provision-home NAME --initialize PARTITION`. It supplies the optional phrase on the first line and the password on the second. The initial machine slot uses the owner’s password-derived credential in both cases.

For manual enrollment on a new disk, `trustctl encryption initialize-machine PARTITION` uses the first person’s recovery phrase for a temporary slot. It checks that the partition has Luft’s machine type, immediately follows the system partition and has no recognized disk signatures. It creates a LUKS2 volume with a Btrfs file system.

For the first account, `trustctl encryption provision-home NAME` reads the same personal phrase and the password on separate lines. Trustd assigns an account UUID and creates the private volume. It verifies both the home and the account’s dedicated recovery slot on the shared volume before removing the temporary slot. The LUKS volume key stays internal. The encrypted volume keeps the pending UUID, account and reserved slot so an interrupted operation can resume.

To add someone else, use `--authorize EXISTING_NAME` and supply the existing account’s recovery phrase before the new person’s phrase and password. The accounts have independent recovery slots.

Monument shows the 12 recovery words in one numbered box. Anyone looking at the screen can read them. If you started typing a password before the recovery box appeared, Monument discards that input and waits for you to press Enter or select a word.

Type the first four letters of each word, or the whole word if it’s shorter, then press Space or Tab. Select a word to correct it. Monument checks the spelling and the phrase checksum as you type. Press Enter to submit the key. Only the storage service can confirm that the key belongs to this volume. The password field that follows hides what you type.

### Signing in

The directory `/sysroot/luft-accounts` identifies a provisioned system even before the deployment mounts `/var`. Public records live in `/var/lib/luft-accounts`, one per UID, so adding an account leaves the read-only system mount alone. The adjacent partition on the same disk holds the encrypted machine volume. Trustd checks the Linux root type and Luft’s dedicated GPT type (`b23cae22-dcd5-4f2d-80ad-61e815236589`) before using the partition. UDisks ignores this partition, the home images and the private device mappings, so they stay out of Disks and the removable drive controls. After unlocking it, trustd checks the account’s name, UID and primary group against the private registration before attaching the home at `/var/home/<name>`. If something was put in the mount point while the home was locked, trustd renames it to `/var/home/<name>.left-out-1` and mounts the home on an empty folder. Trustd binds the home directly and applies its SELinux label. It checks existing machine mounts against their encrypted backing directories and labels newly attached directories together before starting their services. If preparation fails, it undoes the new mounts in reverse order.

Trustd reads private registrations by their account UUID. Password changes and fingerprint credentials have separate records.

`/etc/passwd`, `/etc/shadow` and `/etc/group` are on the public partition, where someone with the drive could edit them. Machine storage keeps a copy, and the first time it opens after a start, trustd puts back what differs: root’s and every person’s row, their passwords and the groups they are in. A person who isn’t in the copy is removed again. System users and groups, which services add at startup, stay as they are, except for a password that would let someone sign in as one. Until this is done, `pam_luft_sign_in` refuses root and every system user, on the login screen, on a console and over SSH. If something was put back, a sign-in with a security key, card or fingerprint has to be repeated, and if a program was already running as a person by then, the computer has to restart first. The journal names the files.

While someone is signed in, or after they sign out, root can change accounts as on any Fedora system, for example with `usermod -aG docker ada` or `chsh`. `trustd-accounts.service` runs from the first sign-in on, sleeps until one of the account files changes and then updates the copy. A person added with `useradd` instead of Settings has no encrypted home and can’t sign in, but doesn’t get in anyone else’s way. Changing someone’s name, UID, primary group or home folder isn’t supported.

Each personal account has `*` in the password field of the public `/etc/shadow`. Trustd keeps its yescrypt verifier alongside the private registration on encrypted machine storage. With the machine volume locked, trustd derives the storage keys, opens the volume temporarily and checks the private identity and verifier. PAM holds the derived key for this sign-in so opening the session needs only one Argon2id calculation. With machine storage open, screen unlock and administrator prompts can check the verifier directly.

The greeter uses the regular greetd conversation. The storage step in `pam_luft_sign_in` keeps the password on that PAM handle until the account checks have passed. The last account check then sends the credential over the root-only `/run/luft-sign-in/storage` socket, while the login screen is still there to show why a home didn’t open. Systemd starts a separate trustctl process to open both volumes in the system mount namespace before the user manager starts. The greeter process never needs permission to mount a file system. Luft Keyring receives its own grant through the usual PAM step. While the home is locked, the greeter offers the password, enrolled keys or cards that can open storage, and any fingerprint prepared by trusted startup. A screen lock leaves the home open, so the usual fingerprint and device choices remain available.

Each login holds a shared file lock. Closing the last session releases the home once the user runtime directory is gone. A user manager that lingers can keep the home mounted. `loginctl enable-linger` lasts until the computer restarts, because the startup image covers `/var/lib/systemd/linger` with an empty folder in memory. Otherwise a person’s services could start before their home is open, from a folder someone with the drive put in its place. The shared machine volume and [system packages](/inside/system/system-packages/) stay available until shutdown.

Before switching to the installed system, the startup image mounts the deployment’s original PAM, authselect, systemd and other startup configuration over the writable copies, and puts back any of it that was deleted or replaced by a link. A file or folder under one of these names that Luft doesn’t have itself, such as `/etc/crontab`, is renamed to `crontab.left-out-1` and has no effect. The journal lists what was left out. [Rules of your own](/system/system-packages/#rules-of-your-own) go into a system package, which comes from encrypted storage. Until the first sign-in `/usr/local` is an empty filesystem in memory, so programs someone put there on the public partition never run. A link in place of `/var/srv` or `/var/lib/containers` is removed, so the encrypted folders can’t be mounted over anything else. The same goes for [the folders of services](/inside/system/system-packages/#state-on-the-encrypted-volume) that have an encrypted copy. Set-user-ID and set-group-ID files on the public partition have no effect either, since it’s mounted with `nosuid`. OpenSSL configuration stays on the signed image. The certificate index in `/etc/pki/tls/certs` stays writable so it can follow an update and Locksmith can apply the organization’s certificate policy. On the first start of a version, the computer takes the certificate store over from the image, and builds it again only when someone added or blocked a certificate in `/etc/pki/ca-trust/source`. The public partition still holds mutable account files and other state. Secure Boot alone does not authenticate all of that state.

These names in `/etc` are fixed:

| For | Names |
| --- | --- |
| Startup and services | `systemd`, `init.d`, `rc.d`, `tmpfiles.d`, `sysusers.d`, `binfmt.d`, `crypttab`, `sysconfig`, `anacrontab`, `crontab`, `cron.d`, `cron.hourly`, `cron.daily`, `cron.weekly`, `cron.monthly`, `logrotate.conf`, `logrotate.d` |
| The kernel and devices | `udev`, `modprobe.d`, `modules-load.d`, `sysctl.conf`, `sysctl.d`, `request-key.conf`, `request-key.d`, `kmscon`, `mdadm`, `mdadm.conf`, `mdadm.conf.d`, `libblockdev`, `udisks2/modules.conf.d`, `udisks2/mount_options.conf`, `udisks2/udisks2.conf` |
| Signing in and permissions | `pam.d`, `authselect`, `security`, `login.defs`, `nsswitch.conf`, `userdb`, `shells`, `sudo.conf`, `sudoers`, `sudoers.d`, `polkit-1`, `selinux`, `greetd`, `fprintd.conf`, `pam_pkcs11`, `credstore`, `credstore.encrypted`, `ssh/sshd_config`, `ssh/sshd_config.d`, `krb5.conf`, `krb5.conf.d`, `gss`, `default/useradd`, `skel` |
| Certificates and cryptography | `crypto-policies`, `pki/tls`, `pki/rpm-gpg`, `p11-kit`, `pkcs11`, `reader.conf.d`, `default/pcscd`, `opensc.conf`, `opensc-x86_64.conf` |
| Shells and sessions | `profile`, `profile.d`, `bashrc`, `bash_completion.d`, `csh.cshrc`, `csh.login`, `environment`, `environment.d`, `xdg`, `dbus-1`, `fonts`, `alsa`, `asound.conf`, `pipewire`, `pulse`, `wireplumber` |
| Libraries and drivers | `ld.so.conf`, `ld.so.conf.d`, `ld.so.preload`, `ld.so.cache`, `egl`, `glvnd`, `vulkan`, `alternatives` |
| The rest | `NetworkManager`, `ModemManager`, `wpa_supplicant`, `containers`, `extensions`, `rpm`, `dnf/dnf5-plugins`, `dnf/libdnf5-plugins`, `flatpak/installations.d`, `cups/cups-files.conf` |

`/etc/NetworkManager/system-connections` stays yours and is kept on encrypted storage.

Programs also run before anyone signs in, the login screen among them, and none of them has a home or an account that comes from the public partition. The login screen's home, `/var/lib/greetd`, is an empty folder in memory at each start, and so are root's home and the system's Flatpaks until the machine volume opens at the first sign-in. The login screen reads its settings from the system alone, and only the wallpapers it has already decoded are kept, in `/var/cache/luft-greeter`. System accounts in `/etc/passwd` get the names, home folders and shells the image gives them. They keep numbers handed out on this computer unless two accounts would share one.

The policy an administrator put in `/etc/luft/policy.d` and what the computer keeps of its [organization](/organizations/overview/) in `/var/lib/luft-organization` are copied to machine storage and put back along with the accounts.

[System extensions](https://www.freedesktop.org/software/systemd/man/latest/systemd-sysext.html) lie over `/usr`, so one on the public partition could replace the programs that take the password. The startup image therefore covers `/var/lib/extensions`, `/var/lib/extensions.mutable`, `/var/lib/confexts` and the folder of [development builds](/inside/building/#on-an-installed-luft) with empty read-only folders, and `/etc/extensions` is left out like other settings the image doesn’t have. At the first sign-in, `/var/lib/extensions` and the development builds come from the machine volume, and what’s in them is merged together with [system packages](/inside/system/system-packages/#merging-and-settling). `/var/lib/extensions.mutable` and `/var/lib/confexts` stay empty.

Drives can be mounted at startup in `/mnt`, `/media`, `/run/media` and `/var/mnt`. Any other line in `/etc/fstab` could cover the system’s own files, so the startup image turns it into a comment and logs it. That includes bind mounts, FUSE file systems, which run a program of their own choosing, and swap, which would write memory to the drive unencrypted. Disks only accepts folders that work.

An update carries `/etc` over to the next version while the computer shuts down. The encrypted connection profiles are hidden from that step, so they never reach the public partition.

NetworkManager waits for encrypted connection profiles and network state. Bluetooth, Bolt, CUPS and the fingerprint service wait for their private directories. Once the machine volume is open, trustd starts `trustd-storage.target`, which wants all of them. The storage service belongs to the `lp` group so it can set the group on print directories without a general permission to change file ownership. Before CUPS starts, trustd restores the SELinux labels on its cache and spool directories, including `rss` and `tmp`. The machine volume holds these directories, so they remain available after logout. The signed system keeps logs and temporary files in memory and disables core dumps while storage is locked. After the first unlock the journal flushes to encrypted storage, core dumps are enabled on the private volume and the crash collector can access its encrypted report queue. `/var/tmp` moves to the machine volume as well, so large temporary files stop using memory. Other files in `/var/log` remain volatile.

What system packages store in `/var` is [on the machine volume too](/inside/system/system-packages/#state-on-the-encrypted-volume), as are `/usr/local`, `/srv`, the containers root runs and the data of [services from elsewhere](/inside/system/system-packages/#services-from-elsewhere). trustd mounts the first three as soon as the volume is open, and set-user-ID programs work only in `/usr/local`. The records and keys of [other drives](#other-drives) are there as well, and so are the swap files, which is why the [swap service](/inside/system/memory/) uses compressed memory until the first sign-in. The public system holds the rest of `/var`.

### Enrolling a security key or smart card

By default, a [security key or smart card](/inside/security/sign-in/) that returns a verified 32-byte secret can open both volumes. With trusted startup it opens only the home. After checking the signature, the sign-in service sends the secret through a root-only socket. Trustd derives a separate disk key using HKDF-SHA256 with the home UUID and credential ID. The keyring receives its usual secret. A fingerprint match reported by fprintd alone cannot open either volume.

Registration creates an independent random enrollment secret stored outside the directory the user can access inside the encrypted home. It is separate from the personal recovery phrase and rotates whenever the password or personal recovery key changes. With trusted startup it applies only to the home volume. Trustd uses the stored credential to add and test device slots during an active session. It records an unfinished change in that same private area until the sign-in service has saved the device record. After interruption, trustd checks the saved record and removes incomplete slots before publishing the home. Removing a device retires its machine slot, if present, before its home slot. The password stays available.

By default, each account uses two slots on the shared volume, one more if recovery is enabled and one for each enrolled storage device. With trusted startup, each account uses just one recovery slot there. Trustd reserves a slot for changing a password. A full header can limit the number of accounts and devices.

### Retiring a home

After sign-out, `trustctl encryption retire-home NAME UUID --authorize OTHER_NAME` reads the other account’s personal phrase. This leaves a working recovery slot for the remaining account. Trustd checks the private registration for `NAME`, withdraws it, revokes that account’s machine slots and moves its encrypted home and registration to `retired/` on the machine volume. It removes the public record last. An interrupted retirement can resume with the same name, home UUID and authorizing account.

The command leaves the local Unix account in place. Settings uses the administrator’s account password to add or retire an account. Removing an account in Settings also runs `userdel` after retirement. The archived home retains its own keys. Only the archived account’s own credentials can open it. Retirement cannot revoke access to earlier copies of the disk.

`KeptHomes` in trustd’s `Disk` state lists the archived homes while the machine volume is open. Deleting one erases the keyslots in its LUKS header, then removes the image and its record. Restoring one first checks the account’s old password against the home, adds the Unix account again with the same numbers, and enrolls new machine slots with the administrator’s access. A recovery key keeps working, since the home holds its machine credential. Security keys, smart cards and fingerprints have to be added again. The archived record goes last, so the next attempt first undoes one that was cut off.

### Managing a personal recovery key

The signed-in owner confirms their password to create, replace or remove a key. Creating a key adds slots to both volumes without rewriting the data. Removal checks the password slots first and is unavailable with trusted startup.

Each person’s encrypted home holds a root-only copy of the derived machine slot credential when recovery is enabled. It cannot unlock the home. This lets the owner replace a lost phrase after a verified trusted startup with their password. Trustd writes the pending phrase to a root-only file inside the encrypted home before updating and verifying the machine and home credentials, then rotates the enrollment secret. An interrupted replacement resumes at sign-in. The previous phrase stops working once its slots are retired.

### Changing the password

After PAM verifies the current password, trustd adds and tests a second slot on the home and, when the machine accepts passwords, on the machine volume. Once PAM accepts the change, trustd atomically replaces the private verifier and retires the old slots. A refusal discards the staged slots. After an interruption the verifier selects which password can finish the pending change at sign-in.

For a signed-out account, `trustctl encryption reset-login NAME` reads the personal recovery phrase and new password on separate lines from standard input. The personal phrase opens that account’s recovery slot on the shared volume and its recovery slot on the home. Trustd verifies the private account record before staging the new password and replacing the private verifier. A successful reset clears the password delay.

The same personal phrase works when the TPM cannot unlock storage. A password reset leaves the Keyring vault intact. Items protected only by the old password still need that password. A previously enrolled key or card can retain access through its own wrap.

Use Luft’s password service to change the password. A password written to the public shadow entry has no effect, and trustd removes it at the next check. Someone who obtains an earlier copy of a password database keeps that copy. Anyone with privileged access to unlocked machine storage can read the fast verifiers for its accounts.

### Requiring trusted startup

By default the password can open machine storage without a TPM. For a new machine volume, `trustctl encryption require-trusted-startup DEVICE` takes the first person’s recovery phrase on standard input. It checks the running signed startup and seals a TPM slot to Secure Boot in PCR 7 and authorized startup measurements in PCR 11. Enable this before provisioning accounts. The command rejects volumes with existing password or device slots. Removing those slots alone would leave an earlier copy of the LUKS header usable.

An [organization policy](/organizations/policy/#requiring-trusted-startup) can require enrollment. Install Luft checks the layout, TPM and Secure Boot before partitioning. The installed system checks its signed startup at sign-in. Monument uses the existing recovery word prompts. After password authentication, trustd checks the encrypted account records and requires an administrator to confirm their own recovery phrase before converting the machine. The service checks protection again before publishing the home. An unsupported startup prevents enrollment. A measurement change after enrollment follows the usual recovery path, unless Luft saw it coming.

When someone signs in with trusted startup on, or turns it on, trustd keeps the key of their machine slot in memory, readable only by root, until the computer restarts. With it, trustd reseals the TPM slot as the computer shuts down when an update changed [the Secure Boot settings the next start measures](/inside/security/encryption/#when-the-tpm-unlocks), and adds or drops slots as startup images move to another signing key. The notes about what the slots are sealed to stay inside machine storage. If nobody signed in, or the settings changed in a way Luft didn't expect, the next start asks for a personal recovery key. [Trusted startup and the TPM](/inside/security/encryption/) has the details.

Settings turns trusted startup on for everyone. Each registered account needs a verified recovery slot on both volumes. An administrator can request a reminder for people who still need a key. Sign-in delivers the reminder in each person’s session. The administrator confirms their own password and recovery phrase. Trustd checks the private registrations and slot assignments, records the pending change inside machine storage and adds the TPM credential before retiring every account’s password and device credentials on the machine partition. A recovery sign-in can finish an interrupted change. This cannot invalidate previously copied LUKS headers.

With this policy, the outer volume accepts the TPM and each registered account’s personal recovery credential. Passwords, security keys and cards open the separate home volumes. Adding a device or changing a password leaves the outer policy intact.

The startup image signs the `enter-initrd` phase. While that signature applies, `trustd-machine.service` asks the TPM to open the outer volume without prompting. Trustd checks the mapping against the partition and LUKS UUID. It mounts machine storage privately to look for fingerprint credentials, then unmounts it if none were prepared. After the startup image exits, PCR 11 changes. The sign-in service opens the selected home after authentication.

**Fingerprint at startup** is optional. With trusted startup enabled, a signed-in person authorizes the current set of fingerprints with their password. Trustd adds an independent random credential to the home and seals it to the TPM under the signed startup policy. The sealed data includes a digest of the enrolled templates. The account name, UID and home UUID identify the credential.

During trusted startup the TPM releases the credential into private runtime storage. PAM verifies the fingerprint before asking trustd to open the home. Trustd checks the account and template digest again. Changing the enrolled fingerprints requires authorizing them again. Turning off fingerprint startup removes the credential and its LUKS slot. The reader itself supplies no encryption key.

When the TPM cannot open the volume, the greeter asks for the selected person’s recovery phrase followed by their account password. Each subsequent person must also provide their own phrase, even when machine storage is already mounted. Recovery leaves the TPM policy unchanged. After checking the reason for the change, an administrator can explicitly authorize the current signed startup by running the same command with `--authorize NAME` and that person’s recovery phrase. If the TPM cannot unlock storage and everyone has lost their recovery phrase, the shared volume and all homes are inaccessible.

## Other drives

[Disks](/apps/disks/) encrypts other drives in place through trustd. Luft's own partition, partitions the system needs, swap, LVM and RAID are refused, and removable drives aren't decrypted in place. Room for the header comes from free space right after the partition, shrinking ext2/3/4 while unmounted, or shrinking btrfs while mounted; otherwise the drive can only be encrypted by formatting it.

**Unlock automatically** keeps a random key next to the drive's record in `/var/lib/trustd/drives`. That folder is on the machine volume, so the key is as safe as everyone's homes. Once the first sign-in has opened the volume, `trustd-drives-generator` turns each record into a `systemd-cryptsetup@` unit wanted by the drive's device, so the drive unlocks then, or whenever it's plugged in later. An unfinished encryption or decryption of a drive carries on from there too.

A drive stays mounted while it's decrypted, so the system goes on using it through the device it was unlocked as. Until it's unmounted, `61-trustd-drives.rules` keeps showing its partition as encrypted, which stops anything from mounting the same files a second time, and trustd reports it as `off` so Disks knows better. Unmounting it closes that device and udev reads the partition again.
