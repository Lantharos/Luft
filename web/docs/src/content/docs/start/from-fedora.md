---
title: Moving from Fedora or another Linux
description: Back up your files, install Luft on the drive or next to your current Linux, and bring your files, apps and packages over.
sidebar:
  order: 6
asks:
  - switch from fedora
  - upgrade fedora to luft
  - switch from ubuntu
  - switch from arch
  - { ask: keep my files from fedora, to: back-up-your-files }
  - { ask: keep home folder, to: back-up-your-files }
  - { ask: separate home partition, to: back-up-your-files }
  - { ask: dual boot with linux, to: next-to-your-current-linux }
  - { ask: install next to ubuntu, to: next-to-your-current-linux }
  - { ask: where did my dnf packages go, to: bring-everything-over }
  - { ask: dnf install, to: whats-different, shared: true }
  - { ask: sudo dnf upgrade, to: whats-different }
  - { ask: rpm fusion, to: whats-different }
  - { ask: man pages, to: whats-different }
  - { ask: no grub, to: whats-different }
---

Luft is built on Fedora, so a lot of what you're used to stays: the same kernel, drivers and command-line tools. What changes is how the system is put together. Fedora installs and updates packages one by one; Luft is one sealed image that updates as a whole, with your apps and tools kept apart from it.

Luft is always a fresh installation, with an encrypted home for each person. Your files come over as copies, from a backup or straight from the Linux you have now.

## Back up your files

Installing Luft on a whole drive erases everything on it, a separate `/home` partition included. Copy what you want to keep to another drive first:

- Your documents, photos and other folders.
- Hidden files and folders you'd miss, such as `~/.ssh`, `~/.gitconfig` and the settings of your apps in `~/.config` and `~/.var/app`. Rover, GNOME Files and Dolphin show them with <kbd>Ctrl</kbd>+<kbd>H</kbd>.
- The names of your packages, to look through later. On Fedora, `dnf repoquery --userinstalled` lists the ones you asked for.

Open a few of the copies before you go on. A backup is a good idea even when your current system stays, since installing changes the drive.

## Install Luft

Start from a [USB stick](/start/usb-stick/). [Meet Luft](/start/meet-luft/#trying-luft-from-linux) lets you try Luft without one, and can install it on another drive, but not on the drive it runs from.

### On the whole drive

Pick the drive and **Whole drive** when it asks where Luft should go. Install Luft says which systems are on each drive, and nothing is erased until you confirm.

### Next to your current Linux

Choose **Open Disks**, make at least 32 GB of free space there, for example by making your Linux partition smaller, then pick **Free space** in Install Luft. Your Linux stays as it is, and you choose what starts in the firmware's boot menu.

## Bring everything over

- **Files.** Open the backup in [Rover](/apps/rover/) and copy them into your home folder. If your old Linux is still on the computer, its drive shows up in Rover too.
- **Apps.** Get them from [Schelf](/apps/schelf/), which has Flathub's apps and AppImages.
- **Packages.** `schelf install` adds command-line tools and services from Fedora. See [System packages](/system/system-packages/).
- **Wi-Fi.** The networks you join while installing stay.

When you no longer need the old system, [remove it](/system/remove-other-systems/) and use its space for [Luft or your files](/system/remove-other-systems/#where-the-space-goes).

## What's different

| On Fedora | On Luft |
| --- | --- |
| `sudo dnf install` a desktop app | `schelf install`, or [Schelf](/apps/schelf/), installs it from Flathub or as an AppImage |
| `sudo dnf install` a command-line tool or a `-devel` package | `schelf install` adds it to the system, without a password unless it changes how the system works |
| `sudo dnf install` a service, such as Tailscale | `schelf install` adds it to the system after an administrator's password, and it starts with the computer |
| `sudo dnf remove`, `dnf search` | `schelf remove`, `schelf search` |
| `sudo dnf upgrade` | Settings, under System. The new version installs at the next restart, and the one before stays to go back to. Packages you added update by themselves, and `schelf update` updates them and your apps now |
| `dnf info`, `dnf list`, `dnf provides` | Work the same |
| Programs in `/usr/local`, from install scripts or built by hand | Work the same, and stay through updates. [Services](/system/software/#installing-into-usrlocal) go there too |
| `man` and GRUB's tools | Luft starts without GRUB and leaves manual pages out of the system |
| Packages from RPM Fusion and COPR | Luft's image already plays every common video and audio format. Other repositories, such as a COPR project, can be added as [software sources](/system/system-packages/#software-sources) |
| GNOME | [Kestrel](/desktop/overview/), Luft's own desktop. GNOME apps keep working |

Typing `dnf install` out of habit still works: Luft asks whether to install it with Schelf instead. Install scripts that run `sudo dnf install -y` get their packages as system packages, without a question.
