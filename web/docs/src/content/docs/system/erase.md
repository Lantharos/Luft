---
title: Erasing a computer
description: Remove every account, file and app before selling a computer or giving it away, and leave Luft ready for its next owner.
sidebar:
  order: 7.5
asks:
  - factory reset
  - { ask: erase everything, to: erasing }
  - { ask: reset luft, to: erasing }
  - { ask: wipe computer before selling, to: erasing }
  - { ask: what does erasing remove, to: what-goes-and-what-stays }
---

## Erasing

In Settings, open **System**, choose **More**, then **Erase** next to **Erase everything**. Luft asks whether you're sure and for an administrator's password, then restarts and erases before anything else starts. It takes a few seconds. If the power goes, it finishes the next time the computer starts.

Afterwards the computer [welcomes its next owner](/start/for-someone-else/#when-its-owner-starts-it) as if Luft had just been installed for them.

Nothing that was on the drive can be read again, not with your password, your recovery key or the computer's TPM, and not by looking at the drive with other tools. Luft doesn't delete your files one by one: everyone's homes, networks and other secrets are on an encrypted part of the drive, and Luft destroys its keys.

On a computer that doesn't encrypt [each person's home](/system/security/#device-encryption) on its own, Settings doesn't offer this. Install Luft [for someone else](/start/for-someone-else/) onto the whole drive instead, from [a USB stick](/start/usb-stick/).

## What goes and what stays

| Gone | Kept |
| --- | --- |
| Every account, with its files, settings, keyring and fingerprints | Luft itself, at the version that's installed |
| Apps from Schelf, Flatpak apps and system packages you added | Windows or another system on the same computer, and other drives |
| Wi-Fi networks, VPNs, printers, Bluetooth devices and firewall choices | Luft's key in Secure Boot, so there's no blue screen again |
| Security keys, smart cards and USB devices you allowed | Firmware settings and firmware updates |
| The computer's name, language, time zone, machine ID and SSH host keys | |
| Recovery keys and what the TPM held for the drive | |
| The version of Luft before this one | |

Other drives aren't touched. Erase or format them in [Disks](/apps/disks/).
