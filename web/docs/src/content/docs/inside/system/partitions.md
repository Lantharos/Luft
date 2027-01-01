---
title: Changing partitions
description: How Disks asks for one password per plan, moves partitions without losing them to a power cut, and keeps track of the ones inside an extended partition.
sidebar:
  order: 11.8
---

[Disks](/apps/disks/#formatting-and-partitioning) collects changes as a plan and carries them out through UDisks, one after another. Anything UDisks can't do, such as resizing encryption, goes through trustd.

## One password

UDisks asks an administrator separately to unmount, format, open a drive for reading and so on, and forgets the answer between some of them. A plan would ask several times, in the middle of a long copy too.

Disks calls `AllowChanges` on `com.lantharos.Trust1.Drives` instead, which asks once. trustd then keeps a file named after the process in `/run/polkit-1/luft-drives`, and `50-luft-drives.rules` lets that process through for UDisks' actions on drives. The file goes as soon as the connection that asked closes, so the permission ends with the plan, or with Disks if it crashes. [Organizations](/inside/organizations/policy/) that forbid drives still do, since their rules come first.

While a plan runs, Disks also holds an inhibitor in the session with the flag `1 << 5`. Luft's settings service waits for it before it mounts a drive inside the computer, so a partition isn't mounted between two steps.

## Moving

Moving a partition copies it block by block to its new place. The first and last MiB are kept in a journal in `~/.local/state/disks/moves` and written last, so nothing takes a half-moved partition for a whole one. When the old and new places overlap, each stretch is written to the journal before it goes over the old one. After a power cut, Disks carries on from what the journal says.

The drive is read and written with `O_DIRECT`. The kernel caches a whole drive apart from each of its partitions, and keeps that cache for as long as any partition on the drive is open. Reading through it could return what was there before the partition was last written to.

## Copying

A copy is a new partition that the contents are written into. For ext4, exFAT and FAT32, Disks reads which blocks are in use and skips the rest. Other file systems are copied whole. Once it's there, the copy is checked, gets an identifier of its own and grows if it was planned larger. Two file systems with one identifier can't be mounted together, and the original would be taken for the copy. F2FS has no way to change it, so its copies keep the original's.

## Encryption

A LUKS partition is three sizes in one: the partition, the encryption and the file system. To grow it, Disks goes from the outside in, and to shrink it from the inside out, so none is ever larger than what it's in. The file system and the partition are UDisks' to change. trustd's `Resize` changes the encryption, which needs the passphrase, or the key kept to unlock the drive automatically.

## Extended partitions

An MBR table has room for four partitions. Further ones sit inside an *extended* partition, as a chain where the entry for each is stored in the MiB before it. Deleting one renumbers those after it, and the kernel can't renumber a partition that's in use: the table on the drive and the system's idea of it would then disagree.

So before one of them goes, Disks unmounts those after it, waits until the kernel and UDisks agree on the new numbers and mounts them again. If one of them is in use, nothing changes, and if the computer runs from one, those before it stay where they are. Steps in a plan name partitions by where they start rather than by number, since a step can change the numbers the next ones would use.

Moving one takes it out of the chain first, because its entry would be overwritten, and puts it back at the end. Only the journal knows about it meanwhile.
