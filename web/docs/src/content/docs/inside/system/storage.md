---
title: Keeping room on the drive
description: How Btrfs packs half-empty chunks together by itself on Luft's volumes, so metadata has room to grow, what that costs, and why heavy builds can still hold up apps.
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

In a VM with a 48 GiB volume, no room left and 64% of its data chunks in use, 8 builders wrote files at a steady pace, like image builds do, for 200 seconds:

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

## Builds next to apps

Room for another metadata chunk doesn't mean that Btrfs takes it. Before a write, Btrfs sets aside the most metadata it could need, about 640 KiB for a small new file, and releases it once the file is stored. What's set aside may go beyond the metadata chunks by less than 1% of the space that no chunk has taken. Parallel builds that write thousands of small files use that up within seconds, even while a quarter of the metadata is still empty. From then on, everything that writes to the volume waits in one queue, and an app that saves a file waits behind the builds. The drive can look idle meanwhile.

Btrfs would only add a chunk after a whole round of storing files released nothing, and every write that gets its turn starts that over. So while the queue moves, however slowly, a chunk is only added once the existing ones are completely full. With 16 builders at full speed in the VM above, threads waited in 35% of the looks, although nearly 5 GiB were left to allocate.

The queue belongs to one file system. Each home has its own, so builds in one home don't hold up apps in another. This is an app saving 4 KiB files in a VM with 16 GiB that no chunk has taken, metadata 76% used and writes that take 8 ms:

| 16 builders write | Median | 95% took under | Slowest |
| --- | --- | --- | --- |
| Nothing | 0.4 ms | 0.5 ms | 3 ms |
| In the same home | 0.8 ms | 26 ms | 114 ms, 2.4 s at worst |
| In another home | 0.2 ms | 0.3 ms | 5 ms |

None of the settings we tried ends this in the same home:

- `metadata_ratio` can force a chunk, but the kernel gives an empty one back soon after. Builds would fill it anyway: metadata with 3 GiB more room made no clear difference. The kernel's own switch for it, `force_chunk_alloc`, isn't part of Fedora's kernel.
- Shorter `commit` intervals, writing files back sooner and more `thread_pool` threads made no difference. `flushoncommit` made saving slower.
- Turning off the write throttling of a home's loop device, with `mq-deadline` as its scheduler, makes builds faster and shortens the wait. Next to large files, reading in the same home then takes several times as long, so it stays as it is.

What does help is to keep builds in a file system of their own, or to run fewer at once. With 4 builders, hardly anything waited.

## One volume inside another

A home is an image on the machine volume, so making a file last takes a flush of both file systems. That took 54 ms instead of 18 in the same VM. Builds ran about a third slower than on a single file system. With no builds running, saving without a flush took as long as on one.

When memory is short, the kernel can forget which parts of an image changed. The next flush then reads the list of all its extents to find the holes, about 2,500 blocks for half a million extents. Saving in that home waits for it, and so does every flush in the other open homes. On SSDs, trustd therefore formats the machine volume without Btrfs's `no-holes` feature, which records holes as they are made and skips that search.

In a VM with little memory left and an image of half a million extents, an app saved files next to 16 builders, in 9 runs of 40 seconds each way:

| | With `no-holes` | Without |
| --- | --- | --- |
| Runs that froze for 3 seconds or more | 8 | 0 |
| Slowest save in the same home | 7.0 s | 0.8 s |
| Slowest flush in another home | 6.5 s | 0.6 s |
| Files the builders wrote each second | 3,100 | 5,300 |

A read took about 2 ms there. An NVMe drive needs 0.1 to 0.3 ms, so the same image should hold everything up for less than a second, and a larger or more scattered one for longer. With enough memory, nothing froze and both formats were equally fast.

Without `no-holes`, Btrfs also leaves out the block group tree, so opening the volume reads one more block for each chunk: 975 instead of 68 for 920 GB of data. At every start, that adds an estimated 0.1 to 0.3 seconds on an NVMe drive, but around 7 seconds on a hard drive. Hard drives therefore keep `no-holes` and can still freeze this way, for longer than an SSD would.

A volume that already has the feature can't lose it, which includes the machine volume of a computer that was upgraded from a single Btrfs partition. With a drive in memory that adds no delay, the search still held up every home for 0.3 to 0.4 seconds.

The `notreelog` mount option avoids the search by committing the whole volume at every flush. With nothing else running, flushes then took three times as long on that drive and wrote twice as much. trustd doesn't use it, so upgraded computers need the kernel to stop forgetting those parts.

## Looking at it

```sh
sudo btrfs filesystem usage /run/trustd/machine      # what's allocated, used and unallocated
grep . /sys/fs/btrfs/*/allocation/data/*reclaim*     # the switches and what was moved since the mount
grep . /sys/fs/btrfs/*/allocation/metadata/bytes_*   # what metadata holds and what's set aside (may_use)
```

[Room for metadata](/inside/testing-vms/#room-for-metadata) describes the check in a VM.
