---
title: Building Luft
description: Build Kestrel and the apps, try your build on an installed Luft, and build the image and the USB stick.
---

Day-to-day work happens in test sessions that change nothing on the computer, on Luft itself or on Fedora 45.

## What you need

Install [Bun](https://bun.sh), Rust and the [Sabine](https://github.com/Lantharos/Sabine) CLI, then the build dependencies. On Luft, they become [system packages](/system/system-packages/), in one go:

```sh
os/dev/dependencies.sh
```

This installs the compilers and libraries listed in `os/image/packages/build.txt` and the [virtual machine](/inside/testing-vms/#virtual-machines) tools listed in `os/dev/packages.txt`. Some of them bring services or helpers that run as root, so it asks for an administrator's password once. Like any system package, they update by themselves and are built again for every update of Luft. Packages that already come with Luft are skipped, and any that can't be added are listed under Installed, Packages in Schelf, with why.

On Fedora 45:

```sh
sudo dnf install $(cat os/image/packages/build.txt os/dev/packages.txt)
```

Luft itself ships a `sabine` command at `/usr/bin/sabine`, the version its apps are built with, which Luft's updates keep current. When several are on the computer, the newest one runs, so an older `~/.cargo/bin/sabine` hands over to the image's. `SABINE_CLI_PINNED=1` keeps a `sabine` on its own version.

## Kestrel

Keep [Kestrel](https://github.com/Lantharos/Kestrel), [Adler](https://github.com/Lantharos/Adler), [Roof](https://github.com/Lantharos/Roof), [Kontur](https://github.com/Lantharos/Kontur) and Luft in sibling folders named `kestrel`, `adler`, `roof`, `kontur` and `luft`. They build against each other’s checkouts: Kestrel takes a few shared crates from Luft, Adler takes the Wayland protocols from Kestrel, Roof uses those three, and the apps in `apps/native` are built with Adler and Kontur.

From the Luft checkout, build the compositor and shell and try them in a window on a private session bus.

```sh
(cd ../kestrel && cargo build --workspace --locked)
(cd ../roof && bun install --frozen-lockfile && cargo build --workspace --locked && tools/link.sh)
dbus-run-session -- ../kestrel/target/debug/kestrel ../roof/target/debug/roof
```

The image build uses the commits recorded in `desktop/versions.env`. Run `os/image/build.sh part desktop-stack` to build Kestrel and Roof, and `os/image/build.sh part desktop` for the session services and login helpers. Use a [virtual machine](#virtual-machines) for the full session with greetd, PAM and systemd.

## Apps

Settings, Rover, Schelf, Terminal, Barometer, Disks, Keyboards, Terrarium and Install Luft are written with [Adler](/build/adler/) and run from `apps/native`, which needs Adler, Kontur, Kestrel and Sabine checked out next to Luft. Terminal is built around `libghostty-vt`, the terminal inside [Ghostty](https://ghostty.org), which `packages/ghostty/build.sh` builds with a Zig compiler it downloads for that:

```sh
packages/ghostty/build.sh
(cd ../kontur && bun install)
cd apps/native
bun install
bun run preview rover    # Rover in a window of its own Kestrel
bun run check            # type checks
```

Draft is written with Adler too. It comes from schelf.store, so it's an app of its own in the `apps/store` workspace, which [Adler's command](/build/adler/command-line/) builds and runs:

```sh
cargo install --path ../adler/crates/adler-cli
(cd ../kontur && bun install)
cd apps/store
bun install
cd draft
adler dev                       # Draft, with your changes as you save them
adler check                     # types, bindings and messages
adler bundle --target appimage  # what schelf.store gets
```

Every other app runs from its own folder:

```sh
cd apps/store/easel
bun run desktop:dev      # the interface with hot reload, in its native window
bun run check            # type checks
bun run desktop:build    # a release build
```

[Writing a Luft app](/build/writing-apps/) covers starting a new one, and [Testing](/inside/testing/) the test sessions, their modes and what keeps them away from the real system.

## On an installed Luft

Luft's system is a signed, read-only image, so a build of your own goes over it as a [system extension](https://www.freedesktop.org/software/systemd/man/latest/systemd-sysext.html) instead of into it. `os/dev/layer.sh` builds Luft's parts from your working tree exactly as the image build does, in the same Podman builder, on the same Fedora base as the installed image, and lays them over `/usr`:

```sh
os/dev/layer.sh apply                         # Desktop services
os/dev/layer.sh apply desktop-stack native    # Kestrel, Roof, Settings, Rover, Schelf, Terminal, Barometer, Disks, Keyboards, Terrarium and Install Luft
os/dev/layer.sh status                        # what's laid over, from which commit
os/dev/layer.sh reset                         # back to the signed image
```

| Part | Holds |
| --- | --- |
| `desktop-stack` | Kestrel and Roof |
| `desktop` | Session services, settings, search, login helpers, Luft Keyring and the watchdog |
| `boot` | trustd, USB protection and Sushi's shutdown screen |
| `services` | The installer, updater, system packages, sleep, accounts, speech and Windows services |
| `native` | Settings, Rover, Schelf, Terminal, Barometer, Disks, Keyboards, Terrarium and Install Luft |
| `app-NAME` | A store app built with Sabine, called NAME in `apps/store` |

Run it on Luft itself, from a clone of this repository; Luft already has the Git and Podman it needs. The first `apply` downloads the base and sets up the builder, which takes a while and around 8 GB of space; later ones only rebuild what changed. It asks for your password to lay the build over `/usr`, refreshes the system's caches, labels everything for SELinux with the installed policy, restarts the system services the build replaces, and reloads D-Bus. Log out and back in to run a new Kestrel or a new session service.

The build stays across restarts. It's kept on the encrypted storage, so it goes over `/usr` at the first sign-in after a start: the login screen and the services that run before it are the signed image's until then. When Luft updates, the next sign-in takes it off and says so, since a build made for the previous version would hide the update's own files; run `apply` again to put it back on the new version. It goes over [system packages](/system/system-packages/) the same way, and both stay merged.

Some things only change with a new image: SELinux policy, Fedora packages the build needs that the image doesn't have, files in `/etc`, and whatever runs before someone signs in, such as Sushi and SushiBoot. `apply` refuses builds that need libraries or typelibs the installed image lacks, and names the files in `/etc` that differ.

## The image

The image is built with Podman, without root:

```sh
os/image/build.sh                    # localhost/luft:45
os/image/build.sh luft-nvidia        # localhost/luft:45-nvidia
os/image/build.sh part PART          # one part
os/image/build.sh stage PART FOLDER  # what one folder installs into its part
os/iso/build.sh                      # the USB stick, in os/iso/state
```

The first build downloads Fedora packages, the desktop sources and the web runtime, and takes about an hour. Later builds only remake the parts whose sources changed, and the web runtime when `os/image/parts/cef.lock` changes. That file pins the CEF build the image ships and its checksum, which the CEF workflow moves to the newest one Sabine would install. Without signing keys, builds make throwaway ones.

### The parts

`os/image/build.sh plan` lists them with whether each one needs building. Each is an image named after a hash of what it's built from, the Fedora image included, so a part is only built again when one of those changes.

| Part | Holds |
| --- | --- |
| `desktop-stack`, `desktop`, `boot`, `services` | Luft's own programs, as in the table above |
| `twemoji` | The Twemoji colour font |
| `assets` | Luft's cursors and what the FIDO Alliance says about each model of security key |
| `upstream` | bootc, IBus, xdg-desktop-portal, virglrenderer, libusbmuxd and QEMU rebuilt from Fedora's sources with the patches in `os/image/patches`, each in a stage of its own so that a changed patch only rebuilds its package, and Zypak |
| `rclone` | A private cloud drive helper built from Fedora’s signed rclone source and its vendored dependencies |
| `runtime` | Sabine and the web runtime the apps share |
| `helium` | The Helium browser |
| `store` | The schelf.store releases the image comes with |
| `native` | Settings, Rover, Schelf, Terminal, Barometer, Disks, Keyboards, Terrarium and Install Luft, built with Adler at the commit in `desktop/versions.env` |
| `app-NAME` | One of the other apps from `apps/system` |
| `nvidia` | NVIDIA's driver, signed for Secure Boot, in the NVIDIA image only |

`boot` and `nvidia` are signed with the Secure Boot key as they're built. The assets are made again when the Metadata Service publishes a new list, which each build fetches from Luft's copy on `get.luft.computer`.

The apps that need building are built together: one `bun install`, the Rust they have in common compiled once, then each app in turn, a few at a time, before each becomes a part of its own. The Sabine CLI that builds them and the web runtime is kept as an image too, named after its tag and Fedora's release, so it's only built again when Luft moves to a new Sabine.

NVIDIA's modules have two halves: a large core that doesn't depend on the kernel, and a thin layer around it that does. NVIDIA ships the core compiled. Luft compiles it from [NVIDIA's source](https://github.com/NVIDIA/open-gpu-kernel-modules), and RPM Fusion's `akmod-nvidia` builds the layer around it for the image's kernel. The patches in `os/image/patches/nvidia` can change both halves. The source follows the driver version in RPM Fusion's repository, so a new driver needs no change here. The core is kept as an image too, named after the driver version, the patches and GCC's version, so a new kernel doesn't compile it again. On a running system, `/proc/driver/nvidia/version` names `build@luft.computer` as the builder.

The build stops when:

- NVIDIA hasn't published that version's source. Build again once its tag is [on GitHub](https://github.com/NVIDIA/open-gpu-kernel-modules/tags).
- a patch doesn't apply to it, or NVIDIA already has the change. The [patches' README](https://github.com/Lantharos/Luft/blob/main/os/image/patches/nvidia/README.md) says how to remove one.
- the layer in NVIDIA's source isn't the one in RPM Fusion's package. Don't ship that driver until it's clear which copy changed.
- RPM Fusion has replaced the driver, or Fedora GCC, since the build was planned. Start the whole workflow again: running only the failed jobs again keeps the old versions.

The Image workflow publishes both images or neither, so each of these holds back the standard image too.

Luft builds Sabine's Linux host with thread-safe initialization of C++ local statics. The host warms up Vulkan in the background while Chromium can already be drawing. Both paths must use the same device for each frame and its fences.

The cloud drive helper includes Dropbox, iCloud Drive, Google Drive and WebDAV, which also handles Nextcloud. It can mount drives, combine them and sync files kept locally. For the general-purpose `rclone` command and other providers, install the Fedora package through Schelf.

The system installs Fedora’s glibc language packs for the languages in `packages/i18n/src/locales.ts`, including the regional variants those packs provide. The image build checks each listed locale. To use an additional system locale, install its `glibc-langpack-*` package. Machines uses the x86-64 QEMU emulator. The image leaves out the separate i386 emulator and QEMU’s SystemTap tracing scripts.

### Image size and contents

Run `os/image/inventory.py localhost/luft:45 before` to save the unpacked image size, installed packages and system and user services. After a build, run `os/image/inventory.py localhost/luft:45 after --previous before` to see the changes. Add `--with-nvidia` to include the driver image.

The Image workflow saves these inventories and compares them with the last successful build when available. The current limits are 6 GiB for the standard image and 8 GiB with NVIDIA drivers. They cover the complete unpacked layers. An update downloads only the compressed layers the computer needs.

### What goes into a part

Every app, service and piece of Kestrel that goes into the image has an `image.toml` next to it, saying which part it belongs to and what it installs. A part's build sees only its components' folders, the crates and `workspace:` packages they depend on, and the workspace's manifests and lockfiles. Its cache key hashes those, with only the parts of `Cargo.lock` and `bun.lock` the part's crates and packages reach, so a dependency change elsewhere doesn't rebuild it. Anything else it reads goes in `sources`. READMEs, tests, D-Bus introspection and the translators' files are left out, so changing those rebuilds nothing.

```toml
part = "services"
sources = ["desktop/data/emoji.json"]

[cargo]
profile = "release-abort"

[programs]
"/usr/libexec/" = ["updater"]

[files]
"/usr/lib/systemd/system/" = ["data/updater.service", "data/systemd/*.service"]
"/usr/lib/dracut/modules.d/90trustd/" = [{ from = "data/dracut/module-setup.sh", mode = "755" }]

[generated]
"/usr/share/luft/settings-pages/" = "install.ts"

[links]
"/usr/bin/sch" = "schelf"

[enable]
system = ["updater-check.timer"]
user = ["neighbor-notice.service"]
```

- `part` is `desktop-stack`, `desktop`, `boot`, `services`, `native`, `assets`, or `app-NAME` for a Sabine app, which gets a part of its own. A new part also needs a stage of its own in `os/image/parts/Containerfile`.
- `programs` are built from the folder's crates and installed with mode 755, `files` with mode 644. A destination ending in `/` is a folder. `@libexecdir@`, `@bindir@` and `@pamdir@` in installed files become their paths.
- `generated` scripts are run with Bun and the path of an empty folder. The files they write there are installed with mode 644.
- `enable` turns units on by default through a preset.
- Sabine apps install their programs and desktop files through Sabine, so their `image.toml` only lists units, portals and D-Bus services. Settings, Rover, Schelf, Terminal, Barometer, Disks, Keyboards, Terrarium and Install Luft list their desktop files and icons too, and their programs go into `/usr/lib/luft/apps`.

`bun os/image/parts/components/check.ts` finds `include_str!`, imports and Meson paths that reach outside a part's sources, and says what to add.

### Desktop symbols

The `desktop-stack` and `native` parts keep separate symbol files in `/symbols/.build-id`. Only `/stage` goes into the system image. Match a crash report’s build ID to the first two hex digits for the directory and the remaining digits followed by `.debug` for the file. Use the part from the same build as the report.

## Virtual machines

Disk, boot and install changes are tested in the VMs in `os/vm`, never on the host's drives. `os/vm/disk.sh` installs the image you built onto a virtual disk the way Install Luft does, and `SECURE_BOOT=1 os/vm/qemu.sh` starts it with Secure Boot and a TPM. [Testing apps, services and VMs](/inside/testing-vms/#virtual-machines) has the rest.
