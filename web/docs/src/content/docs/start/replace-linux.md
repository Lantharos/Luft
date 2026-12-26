---
title: Replacing another Linux
description: Put Luft in place of a Linux system and keep your files, accounts and network.
sidebar:
  order: 6
asks:
  - replace ubuntu
  - replace my linux
  - separate home partition
  - { ask: keep home folder, to: what-comes-along }
  - { ask: arch linux pacman packages, to: what-doesnt-work-on-such-a-computer }
  - { ask: old system still there, to: what-happens-to-the-old-system }
  - { ask: too full to replace, to: what-happens-to-the-old-system }
---

Install Luft finds Linux systems on the computer's drives and offers **Replace** for those whose home folders live apart from the system:

- Fedora's layout, btrfs with `root` and `home` subvolumes
- a separate `/home` partition, with any file system

A system with everything on one partition, as Ubuntu installs by default, is listed but can't be replaced.

You can start from a [USB stick](/start/usb-stick/), or from the running system with [Meet Luft](/start/meet-luft/#trying-luft-from-linux), which restarts straight into **Replace**. Either way, the installer explains what stays and what changes before anything happens.

## What comes along

| What | What happens |
| --- | --- |
| Your files | Your home folders stay where they are, with their owners unchanged |
| Accounts | Every account comes over with the same user name, IDs and password. The first one, and anyone who was an administrator, is an administrator in Luft |
| Network | Saved connections, Wi-Fi passwords included |
| The computer | Its name and SSH host keys, so other machines still recognise it |
| Other drives | Drives the old system mounted at startup are mounted again, under `/var/mnt` unless they were already under `/var` or `/home` |

Because your home folder stays, so does everything in it: documents, app settings, Flatpak apps you installed for your own account, and your shell configuration.

## What doesn't work on such a computer

Luft keeps [system packages](/system/system-packages/) and extensions from schelf.store on an encrypted volume of its own, which a computer that kept its files doesn't have. They can't be added there, and the packages you had installed don't come along. Apps from Schelf work as anywhere else, and so do extensions in your own folder. To have everything, back up your files and install Luft on the whole drive.

## What happens to the old system

- **On btrfs**, Luft goes into a new subvolume, and the old system is renamed `old-system` and kept until you remove it.
- **With a separate `/home`**, the old system's partition becomes Luft's.

Luft needs about 12 GB: free space next to the old system on btrfs, or the size of the old system's partition otherwise. Install Luft measures it first, and says how much to free up when there's too little.

The old system doesn't start after replacing. Its start entries and boot files go the first time you sign in to Luft. On btrfs, `old-system` stays until you remove it in Disks or Settings, which gives its space to Luft. See [Removing Windows or the old system](/system/remove-other-systems/).

When the EFI system partition is smaller than 1 GB, the old `/boot` partition becomes Luft's startup partition, so it needs to be at least 1 GB.
