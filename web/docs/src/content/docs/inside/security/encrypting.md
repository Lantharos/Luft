---
title: Encrypting and moving the disk
description: How Luft encrypts its partition while installing or in place, moves it encrypted, and encrypts other drives.
sidebar:
  order: 2.5
---

A fresh personal installation boots to Monument from the public system image. Signing in opens the shared data volume and one private home. Existing single-volume installations use [disk encryption and the TPM](/inside/security/encryption/).

## Encrypting while installing

On a whole drive, in free space or alongside Windows, the installer creates the public Btrfs partition after the startup partitions and puts the LUKS2 data partition last. The installer registers the owner, provisions both volumes with the account password and an optional personal recovery key, and opens the home before copying files. It closes both volumes before restart. The first sign-in uses the account password and opens setup without automatic login.

Replacing a Linux system while keeping its files next to Luft can't be encrypted while installing, since those files stay on the same unencrypted partition.

A computer installed for someone else is encrypted with a temporary key until its owner sets it up, and then gets a new volume key as well ([Computers waiting for their owner](/inside/system/unclaimed/)).

## Account volumes

The [single-drive VM](/inside/testing-vms/#single-drive-migration) exercises conversion from an existing installation. Conversion requires enough space for the public image and for copying homes.

An account has a UUID independent of its name and numeric user ID. A `luft-account` token in each LUKS2 header associates the UUID with its password slot. The UUID and slot number are public. Opening a slot proves access to that volume. PAM still has to authorize a desktop session.

Machine storage contains system package images and a root-only `homes` directory. Each home is a sparse LUKS2 image with its own volume key, Btrfs file system and optional recovery key. Without a key, installation generates no phrase and allocates no recovery slots. If the owner chooses recovery, they keep one 12-word phrase. Trustd derives a separate credential for that account’s slot on the shared volume. The phrase also opens that person’s home. It cannot recover another person’s home. For storage, trustd processes the password once with Argon2id v1.3, using 256 MiB, three passes, four lanes and the random account UUID as salt. HKDF-SHA256 derives separate 32-byte keys for machine and home storage. Only these derived keys go into the account slots, which use PBKDF2-SHA256 with 1,000 iterations. The local PAM password check and Keyring are independent of this operation. Entering the password directly into cryptsetup will not open an account slot.

`trustctl encryption open-session` reads the password once and mounts the machine volume under `/run/trustd/machine` and the requested home under `/run/trustd/homes`. If the first home fails to open, it closes the machine volume again. After the last session using a home ends, `close-session` releases that home. Other accounts can keep using the shared volume.

### Sharing the free space

Homes and the system’s own data share the machine volume. A home image has the size of the whole volume but only takes up what is stored in it, so its file system is what decides how much a person can still save. While a home is open, `trustd-space.service` keeps that file system as large as what the home stores plus its share of the space left on the volume. Homes that are open at the same time get equal shares, and a closed home leaves its share to the others. 4 GiB stay free for the system. On a volume under 64 GiB, it’s a sixteenth of it.

What an app or the low space warning reads as free is therefore space that exists. When a home gets smaller, blocks past its new end move first, one Btrfs chunk at a time with pauses in between, so signing in and unlocking the screen never wait for all of them. The service sleeps until a home is opened or closed or swap grows, and otherwise looks again after 10 seconds to 5 minutes, sooner the less space is left. Space that a deleted swap file gives back reaches the homes at that next look.

### Preparing an existing drive

A transition image built with `LUFT_MIGRATE_HOMES=1` runs `luft-stage gate` before greetd reads its configuration. On an existing dedicated Btrfs installation, encrypted or unencrypted, this disables automatic and kiosk sign-in. A shared subvolume or a partition with a different purpose is ineligible for in-place encryption. PAM keeps the desktop closed even if preparation stops. Installations with encrypted homes skip this step. The transition is disabled by default.

Each person signs in to Monument, saves a new personal recovery key and enters it again to check their copy. Going back returns to sign-in. Only a digest of each confirmed key stays in the private preparation directory under `/run`. A restart before preparation finishes discards those confirmations. Once everyone is ready, an administrator starts the upgrade. On an encrypted installation they enter the original disk recovery key. On an unencrypted installation Monument uses the administrator’s newly confirmed personal key. If they already confirmed it in an earlier sign-in, they enter it again.

The root-only service checks power and the administrator’s recovery credential before downloading the booted nightly by registry digest, including its hardware variant. It refuses pending updates and changes of channel. Staging uses a private mount namespace. Before queuing the restart, Luft checks that the staged installation still has room for the 20 GiB public partition and any new encryption header. The EFI partition holds an authenticated request and an enrollment record with account names, key digests and the conversion phase. It contains no recovery words.

Monument requests a restart after the service verifies the saved request. The signed startup image checks for enrollment on the EFI partition it booted from. Sushi asks for the original key only on previously encrypted installations. Each person enters their new key once per upgrade boot, starting with the administrator on previously unencrypted installations. Keep the computer plugged in. After an interruption, boot the same transition image and provide the same keys. The service verifies the request, resumes the move, publishes the new system, converts machine storage and imports the accounts. Once it verifies the imports, it removes the request and restarts. Each person still needs their own key once at first sign-in.

The staging command `luft-stage prepare` takes the existing Btrfs mount, an update tag, an exact SHA-256 manifest digest and the space to reserve in MiB. It uses Install Luft’s signature policy with the image’s built-in signing requirements for the Luft repository. It verifies the digest and the `account-v2` storage label before asking bootc to prepare the system. Before publishing the image it matches every personal account to its home, carries over the UID and group memberships, and rejects conflicting identities. It writes a disabled password field to the public deployment. The original verifiers travel with the data partition in a root-only staging directory. Trustd removes that directory once it has imported every account. System accounts come from the signed image. The active deployment’s private NetworkManager profiles are kept on the partition that becomes encrypted machine storage. The VM harness supplies a local archive signed with disposable startup keys and exercises the disk operations separately from the registry download.

The [signed recovery VM](/inside/testing-vms/#signed-recovery-during-a-partition-table-update) stages a fresh deployment inside the original Btrfs file system. `os/migration/stage.sh` starts with an empty disk image and installs an OCI archive with bootc. It checks the archive against the supplied digest before and after installation. Btrfs reflinks give the boot and system partitions separate files without another full copy. Neither file comes from a used partition, where unallocated blocks can still contain private data.

On encrypted installations, `luft-migration authorize` takes the previous disk’s recovery key through a pipe. It reads the partition UUID and checks the credential types and recovery slot. It computes the size and digest from the staged file itself, then saves and verifies the request on EFI as `luft-request`. The HMAC covers the storage mode, original GPT, LUKS UUID, new partition identifier, space to reserve and final public image digest. The request contains no key. The offline environment needs the same recovery key again. The VM supplies a synthetic key. This step does not authenticate the publisher of the OCI archive.

On unencrypted installations, `--encrypt USER` requires confirmed enrollment. The administrator’s personal recovery key and account name derive a separate temporary credential using HMAC-SHA256 with a migration-specific label. It authenticates the move and opens the new LUKS2 partition during conversion. Luft reconstructs it in memory on each upgrade boot and retires the temporary slot when account import finishes. Users only save their own personal keys.

In the offline startup image, `begin` resumes an authenticated journal if one exists. Otherwise it checks the request and the current partition tables. The system partition must immediately follow EFI. The runner reserves journal space on EFI before asking trustd to shrink the file system. Trustd checks the partition type, startup credentials, battery status and available space. It requires an idle system with a single Btrfs device. It also checks that `public.img` belongs to root, has one link, matches the partition size and agrees with the authorized digest.

For a plaintext source, trustd reserves an additional 32 MiB for the LUKS2 header, unmounts Btrfs and encrypts the partition in place. The request fixes the new LUKS UUID before encryption starts. After an interruption, only a matching volume can resume. Trustd verifies the encrypted file system and staged image before relocation. Conversion cannot erase copies of data previously retained by the drive or in backups.

Repeating the same preparation keeps the same target size. The partition table stays intact until the encrypted blocks have moved. After writing and flushing the journal, the runner unmounts EFI, reopens it read-only and reads the journal back. It releases the mount before opening the disk exclusively.

The runner checks external power before copying, including on a restart. It authenticates the journal and checks the partition tables before changing any blocks. A restart uses the original journal and the same recovery key, even when the original system header is no longer present at the front. Once the new GPT is durable, the machine must restart before provisioning the public system. The runner leaves the journal in place.

Once the partition tables agree, `publish` checks the destination against both tables and opens the new public partition exclusively. It checks the entire source image before writing, skips matching blocks, and stops if the destination contains unrelated data. It verifies each block it needs to read again and checks the full partition digest after flushing the writes. An interruption can be resumed with the same image while the machine volume is still intact.

Before mounting the new public system, `release` reads the published partition exclusively and checks its digest against the authenticated journal. Trustd then opens machine storage with the recovery key, checks the staged file against the same digest and removes it, and the runner removes the relocation request and journal from EFI. Once machine storage has changed, the original block checksums no longer describe it. Continue with account setup instead of repeating the disk move.

### Registering a home

Install Luft runs `trustctl encryption provision-home NAME --initialize PARTITION`. It supplies the optional phrase on the first line and the password on the second. The initial machine slot uses the owner’s password-derived credential in both cases.

For manual enrollment on a new disk, `trustctl encryption initialize-machine PARTITION` uses the first person’s recovery phrase for a temporary slot. It checks that the partition has Luft’s machine type, immediately follows the system partition and has no recognized disk signatures. It creates a LUKS2 volume with a Btrfs file system.

For the first account, `trustctl encryption provision-home NAME` reads the same personal phrase and the password on separate lines. Trustd assigns an account UUID and creates the private volume. It verifies both the home and the account’s dedicated recovery slot on the shared volume before removing the temporary slot. The LUKS volume key stays internal. The encrypted volume keeps the pending UUID, account and reserved slot so an interrupted operation can resume.

To add someone else, use `--authorize EXISTING_NAME` and supply the existing account’s recovery phrase before the new person’s phrase and password. The accounts have independent recovery slots.

For offline conversion, `trustctl encryption import-accounts NAME ...` reads the previous disk key followed by one distinct personal phrase per account. The initial list must match every home on the old volume. The public `luft-importing` marker blocks ordinary startup until all accounts have been imported. After interruption, provide the same names and phrases in the same order. The first account authorizes the subsequent imports. Existing account passwords stay with their owners.

The first time that person signs in, Monument asks for their personal recovery phrase and account password. The phrase lets trustd read the imported verifier on machine storage. PAM checks the password and account policy before trustd opens the home, installs the password slots and generates a fresh yescrypt verifier. The service removes the public activation record after both new slots are committed. A restart before that point asks for the same phrase again. Later sign-ins use the normal account password.

Monument shows the 12 recovery words in one numbered box. Anyone looking at the screen can read them. If you started typing a password before the recovery box appeared, Monument discards that input and waits for you to press Enter or select a word.

Type the first four letters of each word, or the whole word if it’s shorter, then press Space or Tab. Select a word to correct it. Monument checks the spelling and the phrase checksum as you type. Press Enter to submit the key. Only the storage service can confirm that the key belongs to this volume. The password field that follows hides what you type.

The offline conversion stages the old home from the machine volume inside the new private volume. The copy preserves hard links, symbolic links, sparse files and extended attributes. Trustd checks directory contents, ownership, permissions, timestamps and file data before retiring the original and publishing the account. When the home fits with at least 256 MiB to spare, the source stays intact through verification.

With less space, conversion runs offline. For ordinary large files with a single link, trustd flushes each batch to both file systems, compares the data and metadata and saves checksums inside the private home volume. It can then release the corresponding data blocks from the original files. After a restart it verifies those copies against the saved checksums before proceeding. Until the conversion finishes, the two volumes together hold the only complete copy of the home. Keep the original disk’s recovery key and the new personal phrase until the import finishes. Use the same inputs to resume.

Before releasing data, trustd checks the destination capacity and estimates working space for a batch, including the largest individual file. Small files, hard links, sparse files and nested subvolumes may need extra space. Snapshots and shared extents can prevent space from being reclaimed. This process does not erase historical snapshots or securely overwrite old blocks.

### Signing in

The directory `/sysroot/luft-accounts` identifies a provisioned system even before the deployment mounts `/var`. Public records live in `/var/lib/luft-accounts`, one per UID, so adding an account leaves the read-only system mount alone. The adjacent partition on the same disk holds the encrypted machine volume. Trustd checks the Linux root type and Luft’s dedicated GPT type (`b23cae22-dcd5-4f2d-80ad-61e815236589`) before using the partition. UDisks ignores this partition and the private device mappings so they stay out of the removable drive controls. After unlocking it, trustd checks the account’s name, UID and primary group against the private registration before attaching the home at `/var/home/<name>`. If something was put in the mount point while the home was locked, trustd renames it to `/var/home/<name>.left-out-1` and mounts the home on an empty folder. Trustd binds the home directly and applies its SELinux label. It checks existing machine mounts against their encrypted backing directories and labels newly attached directories together before starting their services. If preparation fails, it undoes the new mounts in reverse order.

Trustd reads private registrations by their account UUID. Activation requests, password changes and fingerprint credentials have separate records.

`/etc/passwd`, `/etc/shadow` and `/etc/group` are on the public partition, where someone with the drive could edit them. Machine storage keeps a copy, and the first time it opens after a start, trustd puts back what differs: root’s and every person’s row, their passwords and the groups they are in. A person who isn’t in the copy is removed again. System users and groups, which services add at startup, stay as they are, except for a password that would let someone sign in as one. Until this is done, `pam_luft_sign_in` refuses root and every system user, on the login screen, on a console and over SSH. If something was put back, a sign-in with a security key, card or fingerprint has to be repeated, and if a program was already running as a person by then, the computer has to restart first. The journal names the files.

While someone is signed in, or after they sign out, root can change accounts as on any Fedora system, for example with `usermod -aG docker ada` or `chsh`. `trustd-accounts.service` runs from the first sign-in on, sleeps until one of the account files changes and then updates the copy. A person added with `useradd` instead of Settings has no encrypted home and can’t sign in, but doesn’t get in anyone else’s way. Changing someone’s name, UID, primary group or home folder isn’t supported.

Each personal account has `*` in the password field of the public `/etc/shadow`. Trustd keeps its yescrypt verifier alongside the private registration on encrypted machine storage. With the machine volume locked, trustd derives the storage keys, opens the volume temporarily and checks the private identity and verifier. PAM holds the derived key for this sign-in so opening the session needs only one Argon2id calculation. With machine storage open, screen unlock and administrator prompts can check the verifier directly.

The greeter uses the regular greetd conversation. The storage step in `pam_luft_sign_in` keeps the password on that PAM handle until the account checks have passed. The last account check then sends the credential over the root-only `/run/luft-sign-in/storage` socket, while the login screen is still there to show why a home didn’t open. Systemd starts a separate trustctl process to open both volumes in the system mount namespace before the user manager starts. The greeter process never needs permission to mount a file system. Luft Keyring receives its own grant through the usual PAM step. While the home is locked, the greeter offers the password, enrolled keys or cards that can open storage, and any fingerprint prepared by trusted startup. A screen lock leaves the home open, so the usual fingerprint and device choices remain available.

Each login holds a shared file lock. Closing the last session releases the home once the user runtime directory is gone. A user manager that lingers can keep the home mounted. `loginctl enable-linger` lasts until the computer restarts, because the startup image covers `/var/lib/systemd/linger` with an empty folder in memory. Otherwise a person’s services could start before their home is open, from a folder someone with the drive put in its place. The shared machine volume and [system packages](/inside/system/system-packages/) stay available until shutdown.

Before switching to the installed system, the startup image mounts the deployment’s original PAM, authselect, systemd and other startup configuration over the writable copies, and puts back any of it that was deleted or replaced by a link. A file or folder under one of these names that Luft doesn’t have itself, such as `/etc/crontab`, is renamed to `crontab.left-out-1` and has no effect. The journal lists what was left out. [Rules of your own](/system/system-packages/#rules-of-your-own) go into a system package, which comes from encrypted storage. The startup image also creates the standard folders under `/usr/local` with mode `0755`, then locks the empty filesystem read-only for the rest of the boot. OpenSSL configuration stays on the signed image. The certificate index in `/etc/pki/tls/certs` stays writable so it can follow an update and Locksmith can apply the organization’s certificate policy. On the first start of a version, the computer takes the certificate store over from the image, and builds it again only when someone added or blocked a certificate in `/etc/pki/ca-trust/source`. The public partition still holds mutable account files and other state. Secure Boot alone does not authenticate all of that state.

These names in `/etc` are fixed:

| For | Names |
| --- | --- |
| Startup and services | `systemd`, `init.d`, `rc.d`, `tmpfiles.d`, `sysusers.d`, `binfmt.d`, `crypttab`, `sysconfig`, `anacrontab`, `crontab`, `cron.d`, `cron.hourly`, `cron.daily`, `cron.weekly`, `cron.monthly` |
| The kernel and devices | `udev`, `modprobe.d`, `modules-load.d`, `sysctl.conf`, `sysctl.d`, `request-key.conf`, `request-key.d` |
| Signing in and permissions | `pam.d`, `authselect`, `security`, `login.defs`, `nsswitch.conf`, `userdb`, `shells`, `sudo.conf`, `sudoers`, `sudoers.d`, `polkit-1`, `selinux`, `greetd`, `fprintd.conf`, `pam_pkcs11`, `credstore`, `credstore.encrypted`, `ssh/sshd_config`, `ssh/sshd_config.d` |
| Certificates and cryptography | `crypto-policies`, `pki/tls`, `pki/rpm-gpg`, `p11-kit`, `pkcs11`, `reader.conf.d` |
| Shells and sessions | `profile`, `profile.d`, `bashrc`, `environment`, `environment.d`, `xdg`, `dbus-1`, `fonts`, `wireplumber` |
| Libraries and drivers | `ld.so.conf`, `ld.so.conf.d`, `ld.so.preload`, `ld.so.cache`, `egl`, `glvnd`, `vulkan` |
| The rest | `NetworkManager`, `containers`, `extensions` |

`/etc/NetworkManager/system-connections` stays yours and is kept on encrypted storage.

[System extensions](https://www.freedesktop.org/software/systemd/man/latest/systemd-sysext.html) lie over `/usr`, so one on the public partition could replace the programs that take the password. The startup image therefore covers `/var/lib/extensions`, `/var/lib/extensions.mutable`, `/var/lib/confexts` and the folder of [development builds](/inside/building/#on-an-installed-luft) with empty read-only folders, and `/etc/extensions` is left out like other settings the image doesn’t have. At the first sign-in, `/var/lib/extensions` and the development builds come from the machine volume, and what’s in them is merged together with [system packages](/inside/system/system-packages/#merging-and-settling). `/var/lib/extensions.mutable` and `/var/lib/confexts` stay empty.

Drives can be mounted at startup in `/mnt`, `/media`, `/run/media` and `/var/mnt`. Any other line in `/etc/fstab` could cover the system’s own files, so the startup image turns it into a comment and logs it. That includes bind mounts, FUSE file systems, which run a program of their own choosing, and swap, which would write memory to the drive unencrypted. Disks only accepts folders that work.

An update carries `/etc` over to the next version while the computer shuts down. The encrypted connection profiles are hidden from that step, so they never reach the public partition.

NetworkManager waits for encrypted connection profiles and network state. Bluetooth, Bolt, CUPS and the fingerprint service wait for their private directories. Once the machine volume is open, trustd starts `trustd-storage.target`, which wants all of them. The storage service belongs to the `lp` group so it can set the group on print directories without a general permission to change file ownership. Before CUPS starts, trustd restores the SELinux labels on its cache and spool directories, including `rss` and `tmp`. The machine volume holds these directories, so they remain available after logout. The signed system keeps logs and temporary files in memory and disables core dumps while storage is locked. After the first unlock the journal flushes to encrypted storage, core dumps are enabled on the private volume and the crash collector can access its encrypted report queue. `/var/tmp` moves to the machine volume as well, so large temporary files stop using memory. Other files in `/var/log` remain volatile.

What system packages store in `/var` is [on the machine volume too](/inside/system/system-packages/#state-on-the-encrypted-volume). So are the swap files, so the [swap service](/inside/system/memory/) uses compressed memory until the first sign-in, and the records and keys of [other drives](#other-drives). The public system holds the rest of `/var`. The signed test installation has no hibernation target.

### Enrolling a security key or smart card

By default, a [security key or smart card](/inside/security/sign-in/) that returns a verified 32-byte secret can open both volumes. With trusted startup it opens only the home. After checking the signature, the sign-in service sends the secret through a root-only socket. Trustd derives a separate disk key using HKDF-SHA256 with the home UUID and credential ID. The keyring receives its usual secret. A fingerprint match reported by fprintd alone cannot open either volume.

Registration creates an independent random enrollment secret stored outside the directory the user can access inside the encrypted home. It is separate from the personal recovery phrase and rotates whenever the password or personal recovery key changes. With trusted startup it applies only to the home volume. Trustd uses the stored credential to add and test device slots during an active session. It records an unfinished change in that same private area until the sign-in service has saved the device record. After interruption, trustd checks the saved record and removes incomplete slots before publishing the home. Removing a device retires its machine slot, if present, before its home slot. The password stays available.

By default, each account uses two slots on the shared volume, one more if recovery is enabled and one for each enrolled storage device. With trusted startup, each account uses just one recovery slot there. Trustd reserves a slot for changing a password. A full header can limit the number of accounts and devices.

### Retiring a home

After sign-out, `trustctl encryption retire-home NAME UUID --authorize OTHER_NAME` reads the other account’s personal phrase. This leaves a working recovery slot for the remaining account. Trustd checks the private registration for `NAME`, withdraws it, revokes that account’s machine slots and moves its encrypted home and registration to `retired/` on the machine volume. It removes the public record last. An interrupted retirement can resume with the same name, home UUID and authorizing account.

The command leaves the local Unix account in place. Settings uses the administrator’s account password to add or retire an account. Removing an account in Settings also runs `userdel` after retirement. The archived home retains its own keys. Only the archived account’s own credentials can open it. Retirement cannot revoke access to earlier copies of the disk.

`KeptHomes` in trustd’s `Disk` state lists the archived homes while the machine volume is open. Deleting one erases the keyslots in its LUKS header, then removes the image and its record. Restoring one first checks the account’s old password against the home, adds the Unix account again with the same numbers, and enrolls new machine slots with the administrator’s access. A recovery key keeps working, since the home holds its machine credential. Security keys, smart cards and fingerprints have to be added again. The archived record goes last, so the next attempt first undoes one that was cut off.

### Managing a personal recovery key

The signed-in owner confirms their password to create, replace or remove a key. Creating a key adds slots to both volumes without rewriting the data. Removal checks the password slots first and is unavailable with trusted startup. The temporary conversion of existing installations still requires a recovery key for each person.

Each person’s encrypted home holds a root-only copy of the derived machine slot credential when recovery is enabled. It cannot unlock the home. This lets the owner replace a lost phrase after a verified trusted startup with their password. Trustd writes the pending phrase to a root-only file inside the encrypted home before updating and verifying the machine and home credentials, then rotates the enrollment secret. An interrupted replacement resumes at sign-in. The previous phrase stops working once its slots are retired.

### Changing the password

After PAM verifies the current password, trustd adds and tests a second slot on the home and, when the machine accepts passwords, on the machine volume. Once PAM accepts the change, trustd atomically replaces the private verifier and retires the old slots. A refusal discards the staged slots. After an interruption the verifier selects which password can finish the pending change at sign-in.

For a signed-out account, `trustctl encryption reset-login NAME` reads the personal recovery phrase and new password on separate lines from standard input. The personal phrase opens that account’s recovery slot on the shared volume and its recovery slot on the home. Trustd verifies the private account record before staging the new password and replacing the private verifier. A successful reset clears the password delay.

The same personal phrase works when the TPM cannot unlock storage. A password reset leaves the Keyring vault intact. Items protected only by the old password still need that password. A previously enrolled key or card can retain access through its own wrap.

Use Luft’s password service to change the password. A password written to the public shadow entry has no effect, and trustd removes it at the next check. Someone who obtains an earlier copy of a password database keeps that copy. Anyone with privileged access to unlocked machine storage can read the fast verifiers for its accounts.

Volume key rotation refuses a volume with account slots because each slot requires a separate credential.

### Requiring trusted startup

By default the password can open machine storage without a TPM. For a new machine volume, `trustctl encryption require-trusted-startup DEVICE` takes the first person’s recovery phrase on standard input. It checks the running signed startup and seals a TPM slot to Secure Boot in PCR 7 and authorized startup measurements in PCR 11. Enable this before provisioning accounts. The command rejects volumes with existing password or device slots. Removing those slots alone would leave an earlier copy of the LUKS header usable.

An [organization policy](/organizations/policy/#requiring-trusted-startup) can require enrollment. Install Luft checks the layout, TPM and Secure Boot before partitioning. The installed system checks its signed startup at sign-in. Monument uses the existing recovery word prompts. After password authentication, trustd checks the encrypted account records and requires an administrator to confirm their own recovery phrase before converting the machine. The service checks protection again before publishing the home. An unsupported startup prevents enrollment. A measurement change after enrollment follows the usual recovery path, unless Luft saw it coming.

When someone signs in with trusted startup on, trustd keeps the key of their machine slot in memory, readable only by root, until the computer restarts. With it, trustd reseals the TPM slot as the computer shuts down when an update changed [the Secure Boot settings the next start measures](/inside/security/encryption/), and adds or drops slots as startup images move to another signing key. The notes about what the slots are sealed to stay inside machine storage. If nobody signed in, or the settings changed in a way Luft didn't expect, the next start asks for a personal recovery key.

Settings can enable trusted startup on an existing installation. Each registered account needs a verified recovery slot on both volumes. An administrator can request a reminder for people who still need a key. Sign-in delivers the reminder in each person’s session. The administrator confirms their own password and recovery phrase. Trustd checks the private registrations and slot assignments, records the pending change inside machine storage and adds the TPM credential before retiring every account’s password and device credentials on the machine partition. A recovery sign-in can finish an interrupted change. This cannot invalidate previously copied LUKS headers.

With this policy, the outer volume accepts the TPM and each registered account’s personal recovery credential. Passwords, security keys and cards open the separate home volumes. Adding a device or changing a password leaves the outer policy intact.

The startup image signs the `enter-initrd` phase. While that signature applies, `trustd-machine.service` asks the TPM to open the outer volume without prompting. Trustd checks the mapping against the partition and LUKS UUID. It mounts machine storage privately to look for fingerprint credentials, then unmounts it if none were prepared. After the startup image exits, PCR 11 changes. The sign-in service opens the selected home after authentication.

**Fingerprint at startup** is optional. With trusted startup enabled, a signed-in person authorizes the current set of fingerprints with their password. Trustd adds an independent random credential to the home and seals it to the TPM under the signed startup policy. The sealed data includes a digest of the enrolled templates. The account name, UID and home UUID identify the credential.

During trusted startup the TPM releases the credential into private runtime storage. PAM verifies the fingerprint before asking trustd to open the home. Trustd checks the account and template digest again. Changing the enrolled fingerprints requires authorizing them again. Turning off fingerprint startup removes the credential and its LUKS slot. The reader itself supplies no encryption key.

When the TPM cannot open the volume, the greeter asks for the selected person’s recovery phrase followed by their account password. Each subsequent person must also provide their own phrase, even when machine storage is already mounted. Recovery leaves the TPM policy unchanged. After checking the reason for the change, an administrator can explicitly authorize the current signed startup by running the same command with `--authorize NAME` and that person’s recovery phrase. If the TPM cannot unlock storage and everyone has lost their recovery phrase, the shared volume and all homes are inaccessible.

## Encrypting in place

Settings encrypts an installed Luft without moving its files. It needs Luft's own btrfs partition, the computer plugged in, and a recovery key, plus a passphrase without a TPM. Neither key is ever written to the disk or the firmware in the clear.

- **Before the restart**, trustd shrinks the mounted btrfs by the 32 MB a LUKS2 header needs and writes a [request for the next start](#requests-for-the-next-start). With a TPM, the recovery key is sealed into the EFI variable `EncryptingSystemDiskKey` to PCR 7 and the signed policy, so only Luft's own startup image can open it, and only before the system starts. Without one, the request holds the recovery key encrypted with the passphrase (Argon2id and XChaCha20-Poly1305), which gives away no more than the passphrase keyslot will. Until the restart, **Don't encrypt** takes it all back.
- **At the restart**, `trustd-encrypt.service` in the startup image gets the first key, from the TPM or by asking for the passphrase, starts the encryption with `cryptsetup reencrypt --init-only`, and opens the partition so the volume key is measured into PCR 15 as at every later start. The key stays in root's kernel keyring, in memory only, readable by trustd's units and no other service. A [shell opened in the startup image](/inside/system/recovery/#opening-a-shell) gets that keyring emptied first.
- **While it encrypts**, trustd carries on in the background at the lowest priority, pausing on battery. LUKS2 allows no new keyslots until it's done, so there is one key: the recovery key with a TPM, the passphrase without.
- **Once it's done**, trustd deletes `EncryptingSystemDiskKey`, adds the second key, links the TPM as after installing, and deletes the request. The first restart measures the volume key into PCR 15 for the first time, so the keyring asks for your password once.

Old blocks are encrypted where they are. An SSD that keeps copies of blocks after they're rewritten may still hold earlier unencrypted data, as with any encryption that starts after the data was written.

## Requests for the next start

Moving Luft to another drive, encrypting it in place and [erasing the computer](/inside/system/unclaimed/#erasing) happen in the startup image, where Luft's partition is already open. What they should do is kept in `luft-next-start` at the top of Luft's own file system, never in the firmware. On an encrypted Luft that puts the request inside the encryption, so only the running system can write one: another system started on the computer, or a firmware shell, can't make the next start copy Luft somewhere.

Each request has a random ID, and an EFI variable (`MovingSystemDisk`, `EncryptingSystemDisk` or `ErasingSystemDisk`) holds the ID of the one that waits. A request only counts while its ID is the one in the variable, so one left on an earlier copy of Luft is never picked up. Whoever can write firmware variables can call a waiting request off or make it run again, and nothing more: the variable names no partition and holds no key.

A request on an unencrypted disk is as trustworthy as the disk, and encrypting in place starts from exactly that: it protects what is written from then on, not against someone who changed the disk before.

Meet Luft's requests to change Luft's size are the exception, because they come from Windows, which can't write into Luft. They stay in the EFI variable `LuftResize` and can only ask to grow, shrink or trim Luft's own partition, which trustd checks against the space Luft needs ([Resizing and removing Luft](/inside/system/resizing/)).

## Moving the encrypted system

When Luft moves to a new partition, for Meet Luft or to another drive, the new partition gets a copy of the LUKS2 header, so both use the same volume key and keyslots while btrfs moves the files across. The copy is opened with the recovery key the TPM keeps for Luft, which never leaves memory. A move to another drive keeps the LUKS UUID too, so the recovery key, passphrase, TPM token and PIN keep working and no new recovery key is made.

Encrypting different data at different places with one XTS key reveals nothing more than one disk written over time does. The old copy's header is wiped and its blocks trimmed once btrfs no longer uses it; on a drive that doesn't erase trimmed blocks, they stay readable to whoever has the volume key until something writes over them, like blocks freed inside one encrypted disk.

During a move, both halves carry a `luft-move` token in their header with the btrfs file system's UUID. The startup only opens partitions on the system disk's drive that have the token, and closes one again unless the file system inside has that UUID, so a header copied onto another partition only opens to noise. Nothing about a move is kept in firmware variables, so resetting them halfway can't keep Luft from starting.

## Other drives

[Disks](/apps/disks/) encrypts other drives in place through trustd. Luft's own partition, partitions the system needs, swap, LVM and RAID are refused, and removable drives aren't decrypted in place. Room for the header comes from free space right after the partition, shrinking ext2/3/4 while unmounted, or shrinking btrfs while mounted; otherwise the drive can only be encrypted by formatting it.

**Unlock automatically on this computer** keeps a random key next to the drive's record in `/var/lib/trustd/drives`. It requires Luft to be encrypted, so that key is as safe as the TPM-protected disk. `trustd-drives-generator` turns each record into a `systemd-cryptsetup@` unit wanted by the drive's device, so the drive unlocks at startup or whenever it's plugged in. With encrypted homes, that folder is on the machine volume, so those drives unlock right after the first sign-in, and an unfinished encryption or decryption of a drive carries on from there too.
