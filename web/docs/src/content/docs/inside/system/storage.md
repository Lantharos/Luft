---
title: Keeping room on the drive
description: How Btrfs packs half-empty chunks together by itself on Luft's volumes, so metadata always has room to grow, and what that costs.
sidebar:
  order: 8.8
---

Btrfs hands out a drive in chunks, usually 1 GiB each, that hold either data or metadata. Files that come and go, as when apps update or images are built, leave many data chunks half empty. Once every part of the drive belongs to a chunk, metadata has nowhere to grow. Apps then hang while the drive has little to do, because every write waits for a bit of room in the metadata, and in the end the volume refuses new files with a third of it free.

So Luft has Btrfs move what's left in the emptiest data chunks together and give the empty ones back. It's on for the system volume, the encrypted machine volume and every open home. Other drives, and the ones you plug in, stay as they are.

## When it runs

The kernel does the work, through two switches in `/sys/fs/btrfs/UUID/allocation/data`:

- `dynamic_reclaim` decides which chunks are worth moving by how much of the drive no chunk has taken. With 10 chunks' worth or more, that's none. Below that, chunks may be fuller the less is left: up to 10% full with 9 chunks left, up to 70% with 3.
- `periodic_reclaim` looks for such chunks after a commit, every 30 seconds at most, and moves the emptiest first. Each one it empties makes it pickier, so it stops as soon as it can. Without this switch, only a chunk that drops past the limit at that moment is moved, which misses the ones that were emptier all along.

Nothing wakes up for this, since the kernel's cleaner already runs after commits. With enough room left, it only compares numbers in memory.

Metadata chunks are never moved. Packing them would take away the very room that metadata grows into.

## Turning it on

The kernel forgets both switches when a volume is unmounted, and Btrfs announces a mount with no event of its own. `trustd-space.service` wakes when a volume is mounted, and at least every 5 minutes while a home is open. It turns the switches on for the machine volume and the open homes once one of them has less than 10 chunks left. Until then the kernel would do nothing with them, so signing in on a drive with enough room costs no more than reading a few numbers. The system volume isn't looked at while it's in use, so `trustd-system-disk.service` turns them on at every start, once any change to its size is done.

Up to Linux 7.4, the kernel only begins after a chunk's worth more data was deleted than written since the switch was turned on. A volume that slowly fills up never gets there, no matter how little room it has. trustd therefore sets two chunks aside in a file without a name, turns the switch on and deletes the file. That writes no data.

After a pass that gives no chunk back, the kernel waits for as much deletion again. That happens when none of the chunks it picked can move, for example because they hold a swap file. [Counting everything that's deleted](https://git.kernel.org/linus/9caa079fe66b1c06fd865ff4baa77e1e02370b33) improves both in the kernel after 7.4.

Moving a chunk takes metadata itself, and the kernel stops trying once that fails. With less than one chunk left and less than 40 MiB of metadata free, trustd therefore waits for the next look. Deleting some files is enough for it to begin.

## What it costs

In a VM with a 48 GiB volume, no room left and 64% of its data chunks in use, a load like image builds ran for 200 seconds:

| | Without | With |
| --- | --- | --- |
| Files refused, with 16 GiB free | 20,128 | 0 |
| Looks that found a thread waiting for metadata | 8.6% | 0.8% |
| Writing a small file, 95% took under | 21 ms | 4 ms |
| 99% took under | 79 ms | 19 ms |
| Written to the drive | 15.6 GiB | 10.7 GiB |

Getting out of that state moved 2.2 GiB once, within 20 seconds, and the slowest small file took 128 ms meanwhile. In eight minutes of heavier builds that wrote 90 GiB, it moved 4.2 GiB in all and then stopped. That's little enough that it isn't put off on battery: moving that much takes seconds on an SSD and a minute or two on a hard drive, and apps that hang wouldn't wait for the charger.

A balance on a timer, as btrfsmaintenance does, was the alternative. It runs whether or not there's a need, moves chunks up to a fixed limit, and can come days after the room ran out.

While chunks move, Btrfs refuses to change its size, take another device or turn on a swap file. trustd and `luft-swap` wait for it to finish, and a home that should change its size is looked at again 10 seconds later.

## Looking at it

```sh
sudo btrfs filesystem usage /run/trustd/machine      # what's allocated, used and unallocated
grep . /sys/fs/btrfs/*/allocation/data/*reclaim*     # the switches and what was moved since the mount
```

[Room for metadata](/inside/testing-vms/#room-for-metadata) describes the check in a VM.
