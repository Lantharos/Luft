---
title: How Luft fits together
description: The image, the boot chain, Kestrel, the apps and the services behind them, and where each of them keeps its state.
---

Luft is a Fedora system with its own desktop, apps, boot chain and security services, assembled in [Lantharos/Luft](https://github.com/Lantharos/Luft) and shipped as one signed image.

## The image

Luft ships as a [bootc](https://bootc-dev.github.io/bootc/) image built on `quay.io/fedora/fedora-bootc:45`, published as `ghcr.io/lantharos/luft:1` and `:1-nvidia`, with nightly builds as `:1-nightly` and `:1-nightly-nvidia`. Luft's versions start at 1 and don't follow Fedora's. Every build compiles Kestrel, the keyring, trustd, Sushi and the apps from the repository, and adds the codecs and NVIDIA's driver while it's built.

- The image is put together from **parts**, each an image named after a hash of its sources, so a build only remakes what changed. [Building Luft](/inside/building/#what-goes-into-a-part) explains how a folder joins a part.
- It's split into **layers by package**, so an update downloads only the layers whose packages changed. The NVIDIA image is the standard one plus the driver, so they share every layer below it.
- It's **sealed**: a signed startup image names the image's exact root file system by its composefs digest. Nothing is layered on top on the computer. Apps come from Flatpak and AppImages, and the Fedora packages someone adds, command-line tools among them, are merged over it as a system extension ([System packages](/inside/system/system-packages/)).

Releases come from tags, and nightly builds from main whenever one is started. [Updates and releases](/inside/system/updates/) covers how a computer moves between them.

## The boot chain

```
firmware → shim (signed by Microsoft) → SushiBoot (Luft's key)
         → startup image: kernel + initramfs + command line (Luft's key)
         → composefs root, checked file by file against the digest
```

- **SushiBoot** is Luft's UEFI boot menu. It reads Boot Loader Specification entries, counts tries for new versions and falls back to the last one that worked, and measures what it starts into the TPM like systemd-boot.
- **Sushi** is the boot splash, in place of Plymouth. It keeps the firmware logo on screen from power-on to the login screen, asks for the passphrases of drives that need one at startup, and explains why Luft couldn't start.
- **trustd** handles Secure Boot key enrollment, keeps shim and SushiBoot up to date, opens everyone's [encrypted homes](/inside/security/encrypting/) as they sign in, links them to the TPM, grows Luft into free space, and encrypts other drives in place. `trustctl` is its command line.

[Boot and recovery](/inside/system/boot/) follows a start from power-on to the desktop, and [Keys, signatures and the build](/inside/security/keys/) says which key signs what.

## Kestrel and Roof

[Kestrel](https://github.com/Lantharos/Kestrel) is Luft’s Wayland compositor. [Roof](https://github.com/Lantharos/Roof) draws the desktop, lock screen and login screen with [Adler](/build/adler/). The Luft image pins all three revisions in `desktop/versions.env`.

| Part in Luft | What it does |
| --- | --- |
| `desktop` | Installs the session entry points, user units and portal preferences, and keeps Kestrel's display open across restarts (`desktop/wrapper`) |
| `services/session` | Manages the session: what runs in it, logging out and going idle |
| `services/settings` | Manages system settings, power, printing and time zones |
| `security/crates/greeter`, `services/search`, `services/post` | Provide the login service, file index and Post |
| `security/crates/keyring` | Keeps secrets and requests credentials through Roof |
| `services/watchdog` | Checks compositor health and handles graphics failures |

The session identifies as `Luft:GNOME`, since Chromium and Electron apps keep their passwords in the keyring only on desktops they know. Desktop portals come from `luft-portal`. [Rover](/apps/rover/) provides file dialogs and Luft Keyring provides secrets. See [the session](/inside/desktop/kestrel/) for startup and crash recovery and [the Vulkan compositor](/inside/desktop/vulkan-compositor/) for rendering and window management.

## The apps

Settings, Rover, Schelf, Terminal, Barometer, Disks, Draft, Keyboards and Install Luft are native apps written with [Adler](/build/adler/) and its interface kit, [Kontur](/build/kontur/), which has a [repository of its own](https://github.com/Lantharos/Kontur). Their programs are in `/usr/lib/luft/apps`. Terrarium is written with Adler too and comes from schelf.store. The other apps are built with [Sabine](https://github.com/Lantharos/Sabine): a Svelte interface on a Rust native side, running on a system-wide web runtime that ships in the image, so no app prepares anything on first launch. [Writing a Luft app](/build/writing-apps/) starts one, and [Opening Settings and Keyboards](/build/links/) has the links any app can use to open their pages.

| Package | Provides |
| --- | --- |
| `packages/web/ui` (`@luft/ui`) | Design tokens, Open Runde and Maple Mono, window chrome, controls, dialogs, the command palette, motion presets and date, size and path formatting |
| `packages/web/taskbar` (`@luft/taskbar`) | How taskbars and islands are arranged on the screen's edges, for the previews in Settings |
| `packages/app` (`luft-app`) | The native window with its blurred sidebar, single-instance activation, Roof's palette, D-Bus, portals, settings files and folder watching |
| `packages/web/motion` | Motion tokens for the apps, matching the springs in Adler |
| `packages/dbus` | D-Bus connections, service properties and named errors |
| `packages/system/software` | System updates, system packages and Fedora's catalog, Flatpak and AppImages, shared by Settings and Schelf |
| `packages/system/*` | What Settings and the other apps share for the system: drives, networking, accounts, fingerprints, trustd, Windows on the same computer, choosing the image, and Meet Luft's plans |

## The services

Apps reach the system through D-Bus services in `services` and `security` that run with only the rights they need: `com.lantharos.Updater1` for updates, `com.lantharos.Packages1` for system packages, `com.lantharos.Trust1` for trustd, `com.lantharos.Installer1` for the installer, `com.lantharos.Accounts1` for online accounts and cloud drives, `com.lantharos.Calendar1` for [calendars](/inside/system/calendars/), and `com.lantharos.Windows1` for Windows on the same computer. Each checks polkit for what it changes, and says why a call failed the way [D-Bus interfaces](/build/dbus/#errors) describes.

Every name is in the `com.lantharos` namespace: app IDs such as `com.lantharos.rover`, GSettings schemas such as `com.lantharos.luft`, and D-Bus names such as `com.lantharos.Kestrel`.

## Where state lives

Every version of the system on the computer has its own copy of `/etc`. An update takes the running version's `/etc`, merges in what the new image changed, and gives the result to the new version; going back starts the older version with the `/etc` it had. `/var` is one folder every version shares.

So anything a service writes to `/etc` belongs to one version only. Going back loses it, and updating from there carries the loss forward for good: a software source added to `/etc/yum.repos.d` would vanish while the list of packages from it in `/var` stayed, and a drive set to unlock by itself through `/etc/crypttab` would stop doing so. The rule follows from that:

- What a Luft service writes lives in `/var/lib/<service>`.
- Defaults live in `/usr`, in the image.
- A stock tool that only reads its configuration from `/etc` gets its view at runtime: from a file in `/run`, from a generator in `/usr/lib/systemd/system-generators` that reads the state in `/var`, or from a drop-in in `/usr` that points it at `/var`. trustd's drives and remote login's choices both reach systemd through generators this way.
- `/etc` is for configuration an administrator chooses for this computer through the system's own tools: the host name, the time zone, network connections, users and groups. Those are meant to merge into each new version.

The one place Luft writes into `/etc` itself is settling system packages: configuration files that packages bring are copied there when they're missing, at every start, so a version that lacks them gets them back. Where the signed image decides about a folder of `/etc`, the packages' files are [shown on top of it](/inside/system/system-packages/#configuration-in-signed-folders) instead.

`/etc/passwd` and `/etc/group` belong to the computer, and systemd-sysusers gives a new system group the next free ID there. Image files carry a group's ID, not its name, so a group that owns files in the image has a fixed ID from 290 up, the bottom of the range Fedora hands out from the top: `luft-keyring` is 290. The image build stops when one comes out different.

`bun .github/scripts/etc/index.ts` keeps the rule. It looks for `/etc` paths in Luft's code, and every one has to be listed in `.github/scripts/etc/allowed.json` with the reason it's fine: the code only reads it, or it's configuration an administrator chooses. A new path fails until it's listed, and a listed path that's gone from the code fails too.

## Memory

When apps ask for more memory than the computer has, the app in front keeps its memory, apps in the background give theirs up first, and only a stuck desktop makes Luft close one. [Memory and swap](/inside/system/memory/) has the details.

- Every app Roof starts gets its own systemd scope in `app.slice`, so its memory counts against it, the whole app closes together, and it stays open when Roof restarts. The new process gives up Roof's memory protection and waits for its scope before the app's program runs.
- `luft-swap` swaps to files on the encrypted drive behind zswap, starting at 4 GB and growing with demand up to the size of memory.
- `luft-settings` protects the focused or fullscreen app with `MemoryLow`, and closes apps only when Kestrel stops drawing while waiting on memory: one that keeps growing first, then the biggest in the background, and the app in front only after a warning about it was shown.
- Kestrel keeps 640 MB that is never reclaimed and up to 1 GB reclaimed last; the session services keep 32 MB each. If the kernel has to pick, apps score 200, Kestrel −900 and the session services −800.
- An app that holds nine tenths of memory is made to give memory back as it asks for more, so it slows down instead of the desktop, and it may run at most a tenth of the processes the computer allows.
