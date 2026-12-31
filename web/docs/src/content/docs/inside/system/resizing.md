---
title: Growing and removing Luft
description: How Luft takes the free space after it, what happens to Meet Luft's space, and how Meet Luft removes Luft from Windows.
sidebar:
  order: 11.75
---

Luft has two partitions of its own besides the ones that start the computer: the system, and right after it the encrypted storage with [everyone's homes](/inside/security/encrypting/#account-volumes). They keep their place and never shrink, so Luft only grows at the end.

## Growing

[Disks](/apps/disks/#giving-luft-more-space) offers free space on Luft's drive with **Give to Luft** and asks trustd's `GrowSystem` for it. trustd extends the encrypted storage's partition into the free space right after it, then the encryption, then its btrfs, all while people keep working. The larger file system [reaches the open homes](/inside/security/encrypting/#sharing-the-free-space) at once.

It needs someone signed in, and a password or recovery key that opens the volume, since the kernel doesn't give its key back. With [trusted startup](/inside/security/encrypting/#requiring-trusted-startup), only a recovery key does. If the power goes out in between, the volume takes up its whole partition at the next sign-in.

When one other partition sits between Luft and the space, Disks first moves that one to the far side, with the same journal as any other move. It stays where it is when it belongs to another system, helps start the computer or is in use.

## Meet Luft's space

The first start after installing from [Meet Luft](/inside/system/meet-luft/) removes what Meet Luft put on the drive: its start entry, and its partitions or its folder. `trustd-system-disk.service` does it in the background, only for partitions whose ID, type and name match what Meet Luft noted. The space stays free, for Disks to give to Luft or turn into a partition.

## Removing Luft

Meet Luft recognises an installed Luft by a partition of the root type `4f68bce3-e8cd-4db1-96e7-fbcaf984b709` named *Luft*, counts the encrypted storage after it as part of it, and shows *Your Luft*.

To remove it, Meet Luft removes the firmware entries for `\EFI\luft\` and `\EFI\luft-start\` and Windows' copies of them. On every EFI system partition holding Luft's files, it deletes those folders and Luft's boot entries with their images, and restores Windows' boot manager as `EFI\Boot\BOOTX64.EFI` where Luft's shim took its place. An EFI system partition the installer made with only Luft on it goes whole. Then Luft's partitions go, and Windows grows into the space when it's right after it. No key is needed, and nothing is left in the TPM, since Luft keeps its sealed keys in the LUKS header.
