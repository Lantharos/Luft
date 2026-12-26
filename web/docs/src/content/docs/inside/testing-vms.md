---
title: Testing apps, services and VMs
description: Type checks, the Rust workspace, D-Bus interface checks, virtual machines and what CI runs.
---

A [nested desktop](/inside/testing/#trying-the-desktop) covers the desktop. Everything else is checked with the tools of its language, and anything that needs a real computer runs in a virtual machine.

## Apps and packages

From an app's folder, `bun run check` type-checks its interface.

An app's interface calls its Rust side through `src/lib/bindings.ts`, which Sabine writes from the commands and events the app registers. `sabine bindings` rewrites it after a change on the Rust side, and `sabine dev` does so by itself. Shared crates with page code of their own, such as `luft-network`, `luft-app` and `luft-fingerprint`, name their bindings file under `[package.metadata.bindings]` in their `Cargo.toml` and rewrite it with their `bindings` example:

```sh
SABINE_BINDINGS=$PWD/packages/web/network/bridge/bindings.ts cargo run -p luft-network --example bindings
```

Their types also land in the bindings of every app that uses them, so run `sabine bindings` in those apps too.

Every Rust crate belongs to one Cargo workspace at the repository's root, with one `Cargo.lock` and the versions of shared dependencies in its `Cargo.toml`. `cargo clippy --all-targets` and `cargo test --workspace --no-fail-fast` there check them all, and `-p NAME` picks one. SushiBoot and the VM's display loader only build for UEFI, so they have no tests and get Clippy for `x86_64-unknown-uefi`; the rollback check below covers SushiBoot's boot counting. Some tests only pass as root, as CI runs them, so a few failures on your own account can be expected.

Services test their own logic with `cargo test`, often against a stand-in server, such as `services/accounts` with token exchange and conflict names.

## Desktop integration

Run `.github/scripts/desktop.sh` from the Luft checkout. It fetches the Kestrel, Adler and Roof commits in `desktop/versions.env` into `target/desktop-stack-src` and builds them against the shared crates and extension API of your checkout. The check runs the Kestrel and Roof workspace tests, and Roof’s type and translation checks.

Kestrel and Roof build with their own lock files, which also list what Luft's shared crates depend on. When one of those crates gains a dependency, or a version in Luft's `Cargo.toml` moves past the one they lock, the check stops and names the lock file that no longer fits. Update it in the checkout beside Luft, commit it there, and put that commit into `desktop/versions.env` together with your change:

```sh
(cd ../kestrel && cargo metadata --format-version 1 >/dev/null && git diff Cargo.lock)
(cd ../roof && cargo metadata --format-version 1 >/dev/null && git diff Cargo.lock)
```

## D-Bus interfaces

Run `bun .github/scripts/dbus/index.ts` to compare the XML installed by Fedora, the interfaces Luft exports and the calls clients make. The check reads the provider descriptions from the Kestrel and Roof revisions in `desktop/versions.env`. It reads those commits in sibling repositories when present and fetches missing commits into `target/dbus-desktop`. Fedora references are cached for a week in `target/dbus-references`.

An interface document must cover every member. Proxies and stand-ins can use a subset, with matching signatures and property access. Bus policies can only name interfaces and methods that exist.

The introspection of Luft's own services comes from `#[introspect]`, as [Contributing](/inside/contributing/#d-bus-interfaces) describes.

## NVIDIA graphics

Install Luft and Settings find NVIDIA graphics by reading `/sys/bus/pci/devices`. `LUFT_PCI_DEVICES` points them at another folder laid out the same way, to try NVIDIA's offers on a computer or VM without the card:

```sh
mkdir -p ~/pci/0000:01:00.0 ~/.config/environment.d
printf '0x030200\n' >~/pci/0000:01:00.0/class
printf '0x10de\n' >~/pci/0000:01:00.0/vendor
printf '0x28e0\n' >~/pci/0000:01:00.0/device
printf 'LUFT_PCI_DEVICES=%s\n' ~/pci >~/.config/environment.d/90-pci.conf
```

After signing in again, the session sees an NVIDIA card. Removing the file brings back the real devices.

## Virtual machines

Disks, startup, installing and system services are tested in QEMU VMs from `os/vm`, without `sudo` and without touching the host's drives. Never test them with loop devices or mounts on your own computer. The VMs start the same on Fedora and on CI's Ubuntu runners, since the firmware comes from QEMU's firmware descriptors.

| Command | Does |
| --- | --- |
| `os/vm/disk.sh [IMAGE]` | Installs a sealed image, by default `localhost/luft:45`, onto `os/vm/state/disk.qcow2` with the image's own installer. The account `luft` gets the password in `VM_PASSWORD`, `luft-vm1` without it, which is also root's on the serial console and the code for adding Luft's key on shim's blue screen. Signing in opens encrypted storage |
| `os/vm/qemu.sh` | Starts a VM; `--help` lists options such as `SECURE_BOOT=1`, `TPM=0`, `ISO=`, extra drives and `HEADLESS=1` |
| `os/vm/control.py` | Screenshots, keys, clicks and root commands over the serial console of a running VM, and `enroll` on shim's blue screen |
| `os/vm/check.py session` | Starts the installed VM with Secure Boot, adds Luft's key, signs in, checks Kestrel and its services, verifies that Roof refuses sandboxed access to Tandem and screen recording, and opens Settings |
| `os/vm/check.py packages` | The same, then installs a system package and checks that Accounts still answers Settings and USB protection still takes Kestrel's unlock, both started on the `/usr` from before |
| `os/vm/check.py memory` | On an encrypted VM started with little memory: swap grows and shrinks, a fullscreen game keeps its memory while background apps are swapped, and a game that keeps growing is warned about and closed instead of them |
| `os/vm/check.py rollback` | Updates the VM to a new version and checks it's marked good, then to one whose login screen never starts, and checks that after three tries it goes back |
| `os/vm/check.py desktop-rollback` | Signs in until the desktop counts as holding, then updates to a version whose desktop crashes as it starts, and checks that signing in there goes back to the version before |

The desktop checks use virtio-gpu Venus. They need QEMU with D-Bus and OpenGL displays, a Vulkan driver with Venus support, a C compiler and the Vulkan development headers and loader. The log names the device Kestrel uses. The checks read the active display inside the guest. For buffers held in video memory a small Vulkan program copies the pixels to memory the guest can read.

With `GPU=venus`, `qemu.sh` checks the host with `vulkaninfo` and excludes Lavapipe when a hardware GPU is available. An explicit choice of Vulkan drivers takes precedence. On a CPU-only runner Mesa can provide software Vulkan.

For Sabine to share frames with Kestrel, the host’s Virgl renderer must advertise compatible buffer layouts to Venus. A guest can run Kestrel on the GPU while Settings still paints on the CPU. Check for `Painting without shared` in the guest journal and check the host’s Virgl build when this happens.

The `session` and `packages` checks require SELinux to be enforcing. They check the system and user managers for failed units and the boot journal for failed generators, failed starts, repeated automatic restarts and SELinux denials. Missing diagnostics also fail the check.

`LUFT_VM` picks another folder than `os/vm/state`, so VMs can live side by side. `check.py` keeps its screenshots, the serial console, the journal and `bootc status` in `check` inside it when a step fails or times out.

Checks of single parts live in a `vm` folder next to their code and share `os/vm/check.sh`: a check image with the check's files on top of the system, started directly with the image's kernel or installed with `disk.sh`. They build this checkout's programs into `localhost/luft:45` or `localhost/luft-system:45` from `os/image/build.sh`; the times are on a desktop with KVM, after the first build.

| Check | Covers | Takes |
| --- | --- | --- |
| `apps/system/setup/installer/vm/run.sh` | Installing onto a whole drive, beside a kept partition and beside Windows, encryption and the recovery key, and setup on the installed drives | up to 30 min |
| `apps/system/setup/installer/vm/newest/run.sh` | Installing a newer Luft than the stick's from a registry on this computer, with the stick as its cache: online, signed with another key, with the network gone partway and offline, and the installed drives starting | up to 40 min |
| `security/crates/keyring/tools/vm/build.sh`, then `run.sh tpm`, `gone`, `none` | Signing in with a password or a fingerprint, the lock screen, `sudo`, PINs and resealing, with a TPM, after it's gone and without one | 3 min each |
| `packages/shelter/vm/run.sh` | Other programs of the same account can't read the keyring, and the unlock service refuses them | 1 min |
| `security/vm/encryption/run.sh` | On an installed drive with Secure Boot and a TPM, a policy that requires encryption has Luft encrypt itself from the next restart, unlocked by the TPM | 20 min |
| `security/vm/firewall/run.sh` | Network types, per-app and per-program decisions, extension ports, other tables kept, across a restart | 3 min |
| `security/vm/remote-login/run.sh` | Off by default, who may turn it on and sign in, penalties, going back to an older system, a policy that keeps it off or allows only keys | 2.5 min |
| `security/vm/sign-in/run.sh` | Enrolling a software FIDO2 key and QEMU's emulated smart card, signing in with each through greetd with the password off, the keyring unlocking without a TPM, wrong PINs, taking the card out, plugging the reader in while Luft waits for it, pcscd stopping, the reader held back while locked until it's enrolled, and an organization's rules for which ways and whose cards sign in | 13 min |
| `security/vm/apps/run.sh` | Blocked apps don't run for anyone but administrators, from a terminal, through the dynamic loader or as a Flatpak installed anywhere; hidden apps leave the menus; who counts as an administrator follows the group; with only the system's programs allowed, copies, scripts, downloaded programs, the dynamic loader and Flatpaks installed for one person are refused while Flatpaks installed for everyone run | 3 min |
| `security/vm/usb/run.sh` | Only known devices with sticks plugged into other ports, approval, No USB drives, a stick plugged in before start, a stick used before connecting at start while a new one waits for the first sign-in, and starting from a USB drive | 9 min |
| `services/locksmith/vm/run.sh` | A changed policy reaching a running session's locked settings, keeping accounts from being added, automatic sign-in, required encryption, read-only USB drives, Bluetooth, the time zone, the wallpaper, Wi-Fi networks, certificate authorities and hidden apps | 3 min |
| `services/kiosk/vm/run.sh` | The kiosk account made without a password and signed in by itself, the kiosk and one-app accounts running only their apps from anywhere, no way out without an administrator, an administrator's security key opening the way out and another key not, unlocking, starting over clean, leaving the kiosk, and a web kiosk's browser policy reaching only the kiosk | 4 min |
| `services/organization/vm/run.sh` | Joining from a USB stick and an organization's own image, newer policy from its web server and when a network connects, refusing changed, unsigned, foreign and older files, leaving with a release, and rotating to a new key | 4 min |
| `services/crashes/vm/run.sh` | Core dumps and panics become reports for the first person who asks | 1.5 min |
| `services/packages/vm/run.sh` | An unreviewed extension is copied only with an administrator's approval, out of the account's reach | 1 min |
| `services/packages/vm/plain/run.sh` | On an installed drive with the network, command-line tools come and go without a password, packages with a service or a setuid program, or whose scriptlets make one, need an administrator either way, and a package that can't be built doesn't hold back the others | 4 min |
| `services/printers/vm/run.sh` | A network printer and a USB one set themselves up and print | 2 min |
| `services/swap/vm/run.sh` | zram and no swap files on a drive without encryption and on the live USB, then `check.py memory` on an encrypted install with 6 GB of memory | 50 min |
| `services/sleep/vm/run.sh` | Sleeping and waking, and shutting down instead of sleeping on with a low battery | 14 min |
| `services/windows/vm/run.sh` | Fast Startup, the clock, Bluetooth pairings and a hibernated Windows on a real NTFS drive | 1 min |
| `sushi/vm/run.sh` | Starting without a display reaches the login screen, with the graphics driver loading before and after it | 4 min |
| `apps/system/disks/vm/run.sh`, `grow/run.sh`, `move/run.sh` | Removing other systems, growing Luft, and moving it across drives with a power cut in the middle | up to 2 h each |

A drive started directly with the image's kernel has SELinux off, since its files carry no labels; `relabel_root_drive` labels it once, after which `SELINUX="selinux=1 enforcing=1"` starts it enforcing, so a check fails on anything SELinux denies. The Shelter, firewall and remote login checks take `LUFT_VM_CHECK_IMAGE=IMAGE` to check a built image as it is, without this checkout's programs on top, as the nightly does.

`disk.sh` runs the temporary installer with SELinux in permissive mode so it can label files as it creates them. The installed system boots with SELinux enforcing. Luft opens a text console only with Developer tools on, so the script enables them on the VM drive for automated sign-in over the serial console. Even then the console turns root away until someone has signed in at the computer, so `check.py` types the account's password at the login screen first.

The installer check uses its own check image. A service reports over the serial console that the system started through SushiBoot and that setup stayed on screen.

For startup, `qemu.sh` also takes:

| Variable | Effect |
| --- | --- |
| `TPM=0` / `TPM=1.2` | No TPM, or an old one, instead of a TPM 2.0 kept next to the disk |
| `XRES=3440 YRES=1440` | The monitor's resolution, 1920×1080 without it |
| `GPU=vga` | QEMU's standard VGA instead of virtio |
| `GPU=venus` | The host's graphics card for Vulkan in the VM, through virtio-gpu Venus |
| `FRAMEBUFFER=1024x768` | Hands SushiBoot a smaller framebuffer, as some firmware does |
| `EDID=1` | Describes the monitor to SushiBoot |

`FRAMEBUFFER` and `EDID` start a small unsigned loader before shim, so they need Secure Boot off. To see a start frame by frame:

```sh
os/vm/record.py frames --seconds 40 --type "16:luft-vm1"   # types the password at 16 s
os/vm/frames.py frames                                     # when the screen went black, froze or changed mode
os/vm/control.py shell 'journalctl -b -1 -u sushi'         # the previous start's journal
```

On an installed Luft, the boot splash's update screen can be previewed with Plymouth's commands, which Sushi answers:

```sh
sudo plymouth change-mode --updates
sudo plymouth system-update --progress=40
sudo plymouth display-message --text="Upgrading firefox"
```

## CI

On every push and pull request, `.github/workflows/checks.yml` runs only what a change can reach: Clippy and the tests of the crates it touches, through their own files, their dependencies or the locked packages they build with, and `bun run check` for the interface packages. It fails when an app's bindings no longer match its Rust side, and runs the D-Bus and units consistency scripts when what they read changes. The `/etc` and image component scripts run on every push, and the extension permissions are compared with the store's when the extension API's types change.

The systemd check takes the user or system scope from each component’s install destination in `image.toml`. Units installed by scripts have explicit scopes in `.github/scripts/units/units.ts`. Run `bun .github/scripts/units/index.ts` to compare the offline systemd analysis with the recorded values.

The Image workflow checks the signed candidates by digest. It installs the standard and NVIDIA images in separate VMs with `os/vm/disk.sh` and runs `os/vm/check.py session` on each. Three more VMs test Shelter, the firewall and remote login on the standard image. Both boot tests and all three security checks must pass before the workflow publishes either version tag or moves the nightly channel. Failed checks keep their serial logs.

Run `check.py rollback` and `check.py desktop-rollback` by hand. The rollback and no-display checks seal images of their own, which need the system before sealing and the signing keys the nightly keeps to its build.

## Room for metadata

`KERNEL=/path/to/vmlinuz os/vm/room/run.sh` checks that Btrfs [keeps room for its metadata](/inside/system/storage/), with a kernel matching the host's installed modules. The guest fills a 48 GiB volume with files, deletes some of them so that every data chunk is partly empty and none of the drive is left to allocate, then builds up metadata. It mounts the volume again, starts trustd's `share-space`, times small files on their own, next to a steady load like image builds and next to 16 builders that go as fast as they can, and counts threads waiting for metadata. With the 16 builders some [still wait](/inside/system/storage/#builds-next-to-apps). At the end it mounts the volume once more and opens a home, and checks that both are looked after.

`run.sh off` does the same without trustd, to show what happens then: files are refused and threads wait. `run.sh full` starts with no room for metadata at all and checks that trustd gets going once some files are deleted. The files hold only zeros, which QEMU doesn't store, so the drive takes about 1 GB of `$TMPDIR`.

## Single-drive migration

Run `KERNEL=/path/to/vmlinuz os/vm/migration/run.sh` with a kernel matching the host's installed modules. The script builds an initramfs and boots it eleven times with KVM, one disposable disk and no TPM. Set `SECTOR_SIZE=4096` for a disk with 4 KiB logical and physical sectors. It needs the Fedora tools for LUKS, Btrfs, FAT, ext4 and EROFS.

The first boot checks that trustd rejects an oversized shrink, prepares the same smaller split twice and records SHA-256 digests of the encrypted blocks that will move. It resets as soon as the runner has validated the journal on the FAT EFI partition. The second boot copies from the end toward the beginning and forces a reset halfway through. Each restart checks each destination against the manifest before deciding whether to copy its source again. Writes must reach the disk before the next batch can overwrite their sources.

The guest preserves the disk GUID, the system partition GUID and the other partitions. The public partition takes the front of the old system partition. Encrypted state occupies the rest. The mover requires a matching pair of GPTs with 128 entries of 128 bytes. It flushes and reads back each write before continuing.

After the copy is durable, the mover clears and verifies the future public partition, including the original LUKS header, before publishing either partition table. The guest resets halfway through clearing, then checks the entire region is zero before formatting it. This checks the logical blocks. Storage firmware may keep older physical copies.

The VM also resets after writing the backup entries, the backup header, the primary entries and the primary header. During recovery, the `gpt` kernel argument lets Linux find the journal through the backup GPT if the primary header and entries disagree. The last boot uses normal partition discovery.

The source volume has a startup passphrase and a 12-word recovery key. After the split the guest starts a journaled LUKS2 volume key change and resets again. On the next boot it resumes the key change and checks that the startup passphrase is refused. It uses the original recovery key to import the owner’s home and checks that the old key stops working once the personal recovery slot takes over.

The guest verifies the disk and startup partition identities, checks the relocated files, mounts an EROFS extension, and exercises account enrollment, revocation and home recovery. It rejects recovery with another account’s phrase and checks that the personal phrase alone can reset its owner’s password. It checks that network and fingerprint data disappear from the public mount points and return with the machine volume. It imports a home containing a sparse file, hard links and a symbolic link into a private volume. During import a guest process waits for the old copy of a large file to release its blocks, flushes that file and resets the VM. The next boot checks that the source reads as zeros, resumes the import and verifies the encrypted copy against the file’s original checksum. At first sign-in the guest resets after cryptsetup adds the new home password slot, before trustd records it in the account token. The next boot checks for the pending change and retries activation with the personal recovery phrase and the password, which the guest first types wrong. It also adds the owner to the administrators in `/etc/group` before signing in and checks that they’re taken out again.

The guest also runs two PAM sessions for the same account, checks that a rejected login keeps the disk closed, changes the password through PAM and opens the disk again with the new password. With the system mount read-only, it adds a second account, refuses to retire the active home, retires it after logout and checks the encrypted archive with the second account’s recovery key. It then signs in as the original owner. All partition changes happen in the guest.

The manifest authenticates the original GPT, partition identifiers, shift and block digests with HMAC-SHA256 under the original disk’s recovery key. The guest supplies a synthetic key from its initramfs on every boot and checks rejection of an altered request before relocation and an altered manifest during recovery. The final GPT write runs through the standalone `luft-migration` command. The tag cannot detect a replay of a previously valid manifest by itself. These resets exercise the boundaries between writes. The test does not simulate torn sectors, firmware recovery or a signed bootc deployment.

### Signed recovery during a partition table update

First run [signed startup with encrypted homes](#signed-startup-with-encrypted-homes) and shut down the guest. Point `FIRMWARE_VM` at its directory and use a local system image with the same throwaway Secure Boot certificate.

```sh
export FIRMWARE_VM="${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/signed-login"
export LUFT_VM_CHECK_IMAGE=localhost/luft-login-vm-system:45
KERNEL=/path/to/vmlinuz os/vm/migration/firmware/run.sh
```

The test copies just the firmware variables. It builds a separate signed UKI containing the offline runner, then seeds a disposable disk with shim, that UKI and an encrypted system. The firmware starts the UKI from EFI with Secure Boot enabled. Sushi displays upgrade progress while the runner moves the encrypted blocks. The VM resets after the primary GPT entries change and before the primary header is written. On the next start the firmware must find the same UKI. The runner verifies the journal, finishes the update and checks both the moved LUKS UUID and the contents of a file inside it.

The small disk test also checks that a different public image of the right size is refused before the first write. It checks that the staged copy cannot be released early, writes an 11 MiB prefix of the intended image and checks that the runner can finish and verify the partition. It checks that the relocation files are removed from EFI after release and that the other file survives.

For a desktop boot, use a new directory for `MIGRATED_VM`. Set `LUFT_VM_INSTALL_IMAGE` to the sealed image containing the signed UKI. Use the same signing keys for this image and the firmware variables. The preparation guest needs space for its image archive, exported root and helper disk. The archive and helper disk use the local cache directory, separate from the temporary overlay. The runner discards the export after unpacking it. Check the per-user quota with `quota -s` when using a memory-backed directory for the VM. Set `LUFT_BOOTC_MEDIA` to a dedicated directory to keep the archive and clean helper disk between runs.

```sh
export LUFT_VM_INSTALL_IMAGE=localhost/luft-login-vm:45
export MIGRATED_VM="${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/migrated-login"
KERNEL=/path/to/vmlinuz os/vm/migration/firmware/run.sh
LUFT_VM="$MIGRATED_VM" os/vm/homes/bootc/start.sh
```

The runner unpacks a clean helper disk once per image. Each installation uses its own disposable qcow2 overlay, so test accounts and pending changes stay with that run. The guest creates the test account on the source installation. The staging tool transfers the account and its group memberships to the new bootc deployment inside encrypted storage. It authenticates the final image digest and disk layout with the test recovery key, then shuts down. The harness disconnects the preparation media before starting the migration. Only the encrypted test disk remains. After the forced restart the guest publishes the staged file system, changes the machine volume key, imports the owner's document into a new encrypted home and applies the target SELinux contexts before restoring the desktop boot loader. To test sign-in, run the following in a second terminal with the same `MIGRATED_VM` while the guest is at the clock.

```sh
LUFT_VM="$MIGRATED_VM" os/vm/homes/bootc/check.sh --activate
```

The first sign-in uses the synthetic personal recovery phrase and password. On later boots omit `--activate`. The preparation guest writes a failing greeter override and a denying PAM rule into the writable deployment. The check verifies that the running system sees the image’s copies instead, and that network profiles, fingerprint templates and packages are on encrypted storage after login.

The check uses the test account and writes `greeter.png`, `activation.png` on first sign-in, `password.png` and `desktop.png` to the VM directory. It checks both sides of the display handoff, Keyring, the package mount, the imported document and its SELinux label. It signs out and waits for the private home device to disappear. The display check fails if the monitor missed a refresh. A gap means the trace is incomplete. Run this check without other VMs competing for CPU and storage.

To test an update and rollback, start with the stopped, freshly migrated VM before its first desktop boot. Supply a second sealed test image as an OCI archive, signed with the same test keys and containing a different system. The runner attaches the archive read-only. It gives the test VM 10 GiB of RAM and allows the temporary file system at /var/tmp to use up to 5 GiB for unpacking. It checks the imported document, Keyring, encrypted packages and sign-out on all three boots and compares the booted composefs identifiers.

```sh
LUFT_VM="$MIGRATED_VM" LUFT_VM_UPDATE_ARCHIVE=/path/to/update.oci os/vm/homes/bootc/rollback.sh --activate
```

Omit `--activate` if the owner has already signed in. The test uses a local bootc switch. It does not fetch from the update channel. It records display samples for each boot but checks storage independently of timing. Run `check.sh` separately to require a complete display trace.

This exercises OVMF and synthetic credentials. The signed migration test image only runs on the designated virtual machine. The host supplies the expected digest of the local OCI archive. The test does not establish the provenance of a release image.

To exercise the transition image’s own startup service, seal a test system built with `LUFT_MIGRATE_HOMES=1`. Set `LUFT_VM_CHECK_IMAGE` to the sealed image, `FIRMWARE_VM` to a stopped VM with its disposable signing keys enrolled and `LUFT_VM` to a fresh directory. Run `OFFLINE=1 KERNEL=/path/to/vmlinuz os/vm/homes/bootc/run.sh`, then `os/vm/homes/bootc/start.sh`. The preparation guest queues a synthetic enrollment using the local archive. Use the original and personal test phrases from the VM fixtures. Set `PLAINTEXT=1` alongside `OFFLINE=1` to start with a dedicated unencrypted Btrfs partition. Only the personal test phrase is needed. The offline boot encrypts the whole partition before moving it. On slower drives, use `TIMEOUT=2400 os/vm/homes/bootc/start.sh` to allow 40 minutes for this boot. After the restart, run `os/vm/homes/bootc/check.sh --activate`. Keep the signing keys and disks confined to the test environment.

### Sign-in with encrypted storage

Run `KERNEL=/path/to/vmlinuz os/vm/homes/session/run.sh` for a systemd boot with greetd. The guest unpacks the local Luft image, by default `localhost/luft:45`, from read-only installation media. It creates a disposable disk and reuses it on later runs. The exported installation archive lives in the temporary directory for the first run only. Set `LUFT_SESSION_VM` to an empty directory to start over. The runner uses a synthetic local account and a test extension for the package activation service. It checks the disabled public password field and shares five failed password attempts across PAM services. It then checks that screen unlock and sudo both refuse the correct password during the wait and accept it afterwards. With `TRUSTED=1` it splits the attempts across a reboot and fingerprint sign-in. It then starts with a kiosk, which must get its home on encrypted storage before anyone signs in, start over clean, and leave the owner's sign-in working. It checks that the session can write to its encrypted home, that Keyring unlocks and that the package appears under `/opt`. With SELinux enforcing it signs the same person in over SSH and on a text console, and after sign-out checks that both say the files are locked. Wrong passwords from another address have their own count, so they don't hold up the lock screen. After sign-out it waits for the home mapping to disappear and checks the home is unmounted. The root is a labeled ext4 copy with read-only `/usr`, a test deployment ID and SELinux enforcing. This checks the services independently of the signed startup image.

Set `MIGRATION_GATE=1` for the upgrade screens at sign-in. An administrator without a home yet must be able to upgrade later. Two accounts save and confirm different personal keys. The second one then makes a new key in place of the first and chooses to upgrade later, which must let them in. The administrator must wait for both accounts, then supply the original disk key. A wrong key must be refused. A correct key must reach the bootc check, where the guest has no signed deployment. Cancelling must leave the desktop closed. This exercises PAM and the socket with SELinux enforcing. With `PLAINTEXT=1` the administrator confirms encryption and reaches the bootc check with their new personal key alone. Add `GRAPHICAL=1` to interact with Monument instead.

With `AUTHENTICATOR=1`, the runner uses a separate guest disk and emulates a FIDO2 key over UHID. It enrolls the key in a password session, powers off and boots three times to exercise the key PIN, built-in verification and a blocked verifier with PIN entry. Each startup checks the saved document, Keyring and the package. The authenticator stores synthetic credentials on the test disk.

Use `INSTALLER=1` on a fresh, non-TPM session VM to exercise installer account provisioning inside the guest before signing in. This uses the guest’s prepared partitions and checks that the home contains the skeleton files and closes after provisioning. It skips the installer’s disk selection and image copy.

With `SMART_CARD=1`, the guest uses QEMU’s CCID reader and a disposable NSS database. The first sign-in enrolls a card with the account service. The second boot signs in with the card’s PIN, opens the encrypted home and checks the document and Keyring. QEMU needs the `ccid-card-emulated` device.

With `INSTALLER=1`, the guest creates the owner without a recovery key. It refuses a signed enrollment requiring a TPM and joins an organization that requires recovery. It checks key creation at sign-in, local compliance and prohibited account and key changes. After a signed release it exercises optional key management and checks that an account without a key blocks trusted startup.

Combine `INSTALLER=1 TRUSTED=1` to provision the owner under a trusted startup requirement before the first sign-in.

With `TRUSTED=1` alone, the guest requires trusted startup for two existing accounts. It checks that enrollment waits for the second account to create a key, that a non-administrator cannot finish enrollment and that an unsigned boot is refused, then uses a test signing key and software TPM to complete enrollment. It checks that removing a key or creating an account without one fails and replaces a lost key using the owner’s password. It signs its current PCR 11 with a test key and enrolls the machine volume with that policy and PCR 7. After a password sign-in it enrolls a synthetic fingerprint through the account service. On the next boot a simulated reader match exercises the PAM handoff, TPM credential and private home without a password prompt. A third boot extends PCR 7 and verifies that the measurement changed and the fingerprint is unavailable. The guest resets two accounts with their own phrases and checks that the other account’s phrase fails. During recovery the greeter refuses the guest’s phrase for the owner before asking for a password. It then accepts the owner’s personal recovery phrase and account password. All three boots start the machine storage unit, extend PCR 11 and confirm the token can no longer unseal before launching the greeter. After recovery the guest checks that the LUKS policy is unchanged. The guest creates its own signature to test the policy independently of Secure Boot and the firmware.

Set `DUAL=1` with `GRAPHICAL=1` to attach a second display using QEMU’s advertised modes. Use `DUAL=1080p` to give the second display a 1920×1080 monitor profile. Send `trace` through `display.in` just before signing in. A dual-display trace must measure both outputs. The monitor follows DRM refresh events and checks the framebuffer on each output. It rejects a sample if the next refresh has already occurred. The trace cannot distinguish black content from an intentional frame.

With `GRAPHICAL=1`, the runner builds the adjacent Kestrel and Roof checkouts and starts Monument on a virtual GPU with Venus. It needs a Vulkan-capable host. To see the recovery prompt, run with `TRUSTED=1` first, then reuse the same VM directory with `TRUSTED=1 GRAPHICAL=1 RECOVER=1`. The owner’s synthetic recovery phrase is in `os/vm/homes/session/check`. Use `os/vm/homes/session/capture.sh frame.png` to read the current scanout in the guest. This mode waits for interactive sign-in. The test account is `owner` and its password is `owner-password`. Write `poweroff` followed by a newline to `display.in` in the VM directory to shut it down. The runner checks that greetd and Kestrel are running at shutdown. If you started a trace, wait for the 20-second measurement to finish first. A successful run then requires the owner’s Kestrel session and a complete trace with no inactive displays or missing refreshes.

### Signed startup with encrypted homes

Start with a local system image built from the checkout with throwaway keys. The test uses a serial console for automated checks. The signed system supplies the console configuration because startup replaces the writable copy of the systemd settings. `os/vm/homes/seal.sh` adds it to a separate test image and signs the result. Set `LUFT_VM_SYSTEM_IMAGE` to choose a base other than `localhost/luft-system:45`.

Use a fresh VM directory. The preparation guest installs that image with bootc onto a disposable 48 GiB disk. It sets up EFI, a 32 GiB public system and encrypted storage at the end. It queues the test signing certificates for shim. Only the preparation guest runs with SELinux disabled.

```sh
os/vm/homes/seal.sh
export LUFT_VM="${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/signed-login"
export LUFT_VM_CHECK_IMAGE=localhost/luft-login-vm:45
KERNEL=/path/to/vmlinuz os/vm/homes/bootc/run.sh
os/vm/homes/bootc/start.sh
```

In a second terminal with the same `LUFT_VM`, run `python3 os/vm/control.py enroll luft-vm` during the first startup. The VM starts through firmware with Secure Boot, SELinux enforcing and no TPM. Sign in as `owner` with `owner-password`. The serial console accepts the VM root password `luft-vm`. Keep this test disk isolated.

To observe the display during sign-in, start the following in the guest’s root serial console just before signing in. The check runs for 18 seconds.

```sh
modprobe qemu_fw_cfg
install -m700 /sys/firmware/qemu_fw_cfg/by_name/opt/luft/handoff/raw /root/handoff
( /root/handoff /dev/dri/card* 18 </dev/null >/run/handoff.log 2>&1 & )
```

Check `/run/handoff.log` and confirm the greeter and desktop ran under different UIDs during that interval. The monitor waits for each vertical blank on the VM’s first display and reports inactive displays, framebuffer changes and gaps in the refresh sequence. An active framebuffer can still contain black pixels. Use screen captures to inspect what it showed.

For trusted startup, use another empty directory and set `TRUSTED=1` for preparation and `TPM=2` for each startup. This leaves enrollment for the first signed boot. After enrolling the certificates, run the following through the VM controller.

```sh
python3 os/vm/control.py shell --timeout 240 'modprobe qemu_fw_cfg && bash /sys/firmware/qemu_fw_cfg/by_name/opt/luft/provision/raw'
python3 os/vm/control.py shell 'systemctl reboot --no-block'
```

After reboot check `journalctl -b -u trustd-machine.service` and `ls /dev/mapper` inside the guest. Machine storage should be open before sign-in and the home should be closed. Start the same disk without the TPM to test recovery in Monument.
