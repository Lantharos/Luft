---
title: Removing Windows or another Linux
description: Delete Windows or another Linux from Luft, and what happens to its space.
sidebar:
  order: 5
asks:
  - uninstall windows
  - delete windows
  - remove dual boot
  - delete windows partition
  - remove ubuntu
  - remove fedora
  - { ask: removal interrupted, to: if-its-interrupted }
  - { ask: use windows space for luft, to: where-the-space-goes }
---

Once Luft starts the computer, you can remove the other systems on it and use their space for Luft or your files. In Disks, select one of the system's partitions and choose **Remove**, or find it in Settings under System.

Disks names everything that goes and how big it is, and offers to open the system's files in [Rover](/apps/rover/) first, so you can copy what you still need.

| System | What goes |
| --- | --- |
| Windows | Its system, recovery and reserved partitions, and whatever Meet Luft left on that drive. Windows' boot manager and its start entry go too, unless another Windows stays. Windows locked with BitLocker can't be read from Luft, so its files are gone for good |
| Another Linux | Its partitions, its boot files and its start entries |

The partitions that start the computer and anything Luft uses always stay.

## If it's interrupted

Removing first makes sure Luft's own startup is in place and first in the firmware's list, then takes the other system out of the startup list, and only then deletes its partitions. So if the power goes out halfway, the computer still starts Luft, and removing again finishes the job.

## Where the space goes

Space right after Luft can go to Luft straight away, while you keep working. Disks asks for your password for it, or for your recovery key when [trusted startup](/system/security/#trusted-startup) is on.

Space in front of Luft, where Windows usually was, can't be added to Luft. Make it a partition for your files instead. When one of your own partitions sits between Luft and the space, **Give to Luft** moves that partition out of the way first. See [Giving Luft more space](/apps/disks/#giving-luft-more-space).
