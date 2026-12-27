---
title: Memory and swap
description: zswap in front of growing swap files, protecting the app in front, and who gets closed when memory runs out.
sidebar:
  order: 8.75
---

Three parts share the work. `luft-swap`, a system service, decides how much swap there is. Roof says which app is in front, and `luft-settings` protects that app and decides what to close. The kernel's OOM killer stays as the last resort; systemd-oomd is masked. [When memory runs low](/system/memory/) is what people see.

## Swap

zswap compresses pages on their way to swap and keeps them in memory, and its shrinker writes the coldest of them on to disk as memory fills, so swap-ins are mostly decompression and rarely a read from the drive. `luft-swap` turns it on through `/sys/module/zswap/parameters` before it adds any swap: `compressor` `zstd`, `shrinker_enabled` `Y`, `enabled` `Y`. zstd is a module that can't load while the kernel parses its command line, so a kernel argument would leave zswap on lzo. The pool keeps the kernel's limit of a fifth of memory, and zsmalloc is the only allocator the kernel has left. `vm.swappiness` is 133: a page coming back from zswap is cheaper than reading a file from the drive, and one from the drive costs about the same.

`vm.watermark_scale_factor` is 125, so the kernel starts giving memory back in the background when 1.25% of it is about to run out, some 200 MB on a 16 GB computer, rather than the usual 0.1%. NVIDIA's driver asks for 32 KB in one piece on each frame, and when memory is used up in small pieces the kernel would rather close an app than wait for one that size, even with gigabytes of file cache it could drop. In a VM filled that way, with builds running and such requests coming in 120 times a second, the kernel's default closed programs in some runs and 125 in none. `vm.defrag_mode` prevented it too, but made requests wait for memory to be moved ten times as often or more.

The files live in `/var/swap`, numbered from 0. On btrfs, `luft-swap prepare` makes that folder a subvolume of its own, so no snapshot can ever share a swap file's extents, which the kernel refuses to swap to. Each file is made `NOCOW`, which also keeps btrfs from compressing it, set aside with `fallocate` and given a swap header, then turned on with discards, since the encrypted disk passes them through. File 0 has the highest priority and each later one the next lower, so later files only fill once the earlier ones are full and empty first.

| Rule | Value |
| --- | --- |
| First file | 4 GB |
| Add a file | when less than 2 GB of swap is free, 4 GB at a time |
| Most swap | the size of memory, rounded up to a gigabyte, the last step smaller to fit |
| Drive margin | never closer than a tenth of the drive to full, at least 4 GB and at most 20 GB; files shrink to what fits, and none under 1 GB is made |
| Remove a file | the last added one, once it has held under 256 MB for five minutes while the others would still have 3 GB free and a quarter of memory is available |
| Space wanted back | when the drive is past its margin, such a file goes at once |

`luft-swap` checks every 10 seconds and at once when tasks wait on memory for 100 ms within 2 seconds. In the half minute after that it checks every second, if less than 3 GB of swap is free and there is room for more, so swap grows before it is needed rather than when it's already full. At start it turns file 0 back on and deletes any other file left from before; after a restart of the service it takes over the files that are still on. Btrfs refuses a swap file while it [moves chunks](/inside/system/storage/), so `luft-swap` waits up to a minute for that to finish before it turns one on.

With encrypted homes, `/var/swap` is an ordinary folder on the machine volume, which opens at the first sign-in. Luft takes no snapshots of that volume, and btrfs refuses one while a swap file on it is in use. The computer starts with zram, and trustd starts `luft-swap.service` again once the volume is open. The service turns on its first file, moves what zram holds into it as soon as that fits in the memory that’s free, removes zram and turns zswap on.

At startup, `luft-swap-prepare.service` prepares swap in the system mount namespace. That keeps the device visible as `/dev/zram0` in `/proc/swaps` for UDisks. The long-running swap manager runs in its own sandbox.

Swap files are only made when the filesystem holding `/var` sits on dm-crypt: the mount's device, or a partition of it, is a `CRYPT-` device-mapper target, or everything below it is. Everywhere else, on a drive without encryption, such as a Luft that replaced another Linux in its own subvolume, or the live USB, where `/var` is an overlay in memory, `luft-swap prepare` sets up zram as Luft had before: as much as the computer has memory, at most 8 GB, compressed with zstd, with swappiness 180 and no read-ahead. zswap stays off there, since it would compress pages twice. Hibernation stays off everywhere.

Encrypting swap files on such a drive with a key made at each start, through a loop device and dm-crypt, was tried and froze the computer under memory pressure: writing out a swap page then needs the loop device's worker and the filesystem below it to allocate memory, which is exactly what is running out. Mapping the file's blocks on the partition directly avoids that, but btrfs can move those blocks when it balances or shrinks, which Disks does when it resizes Luft, and nothing would stop it from overwriting other files then.

The policy in `luft-swap.cil` labels `/var/swap` and its files `swapfile_t`. A new btrfs subvolume starts out unlabelled, so `luft-swap prepare` runs `restorecon` on the folder at every start, and the files made in it inherit its label. The policy also lets systemd open `vm.swappiness` and `vm.page-cluster` to the service's sandbox, which sets them for swap files once zram is off.

## The app in front

Roof's `com.lantharos.Roof.Memory` interface has a `Windows` property: every normal window with its process, the systemd unit it runs in, its app, its name and whether it's focused or fullscreen, most recently used first. Steam games are apps of their own there, named after the game.

`luft-settings` protects one unit: a fullscreen window's, the focused one first, and otherwise the focused window's. It sets `MemoryLow` on that unit and on every slice above it inside the user's manager, at runtime through `SetUnitProperties`, and sets them back to 0 when the protection moves. Units still protected from before are set back when it starts.

While there is memory pressure, it also lowers the `oom_score_adj` of that unit's processes by 400 and puts it back once the pressure ends or the protection moves. Apps start at 200, and Chromium gives its tabs 300 and the browser itself 0, so the app in front ends up below all others and a tab still goes before its browser. If the kernel's OOM killer has to act, it picks something in the background unless a process of the app in front uses at least a tenth of memory more. Processes with more than 300 asked to be closed first and stay that way, such as a build in the terminal in front.

The share is what the session leaves over: `user@.service`, `user-.slice` and `user.slice` keep 60% of memory under `MemoryLow`, and `session.slice` claims 1 GB of it, so a 16 GB computer protects up to about 8.6 GB of the app in front. Its share never undercuts the desktop's, and no app can claim everything. The cgroup tree is mounted with `memory_recursiveprot`, so the share has to be claimed down the whole chain of slices to reach that one unit; whatever it doesn't use is spread over the rest of the session. Kestrel also keeps `MemoryMin=640M`, which is never reclaimed.

## Growth

While memory pressure lasts, at 100 ms of stalls every 2 seconds or more, `luft-settings` reads `memory.current` and `memory.swap.current` of every app unit every 2 seconds, and stops 30 seconds after the pressure ends. Nothing runs while there is no pressure. An app is growing when, over the last minute, with at least 30 seconds of samples, it grew by 256 MB or more and rose in three of every four samples.

The minute is longer than loading a level or restoring tabs, so a climb that stops isn't growth, and 256 MB a minute is the slowest leak that would fill memory within the time someone notices. A growing app in the background is to blame. The app in front is to blame only while growing past a quarter beyond its protected share; it then loses the protection, which is there to keep a big app smooth and not to feed one that never stops, and it's warned about with "keeps using more memory".

## Closing apps

The watchdog in `luft-settings` asks Kestrel whether its frames reach the screen. When Kestrel has been stuck for 6 seconds and its own cgroup has been waiting on memory a tenth of the time over the last 10 seconds, Kestrel is starved, and one app is closed through its cgroup's `cgroup.kill`. Then at least 10 seconds pass and the same test runs again before the next. In order:

1. Any app to blame, the biggest first.
2. Apps in the background, the biggest first.
3. The app in front, only if a warning naming it was shown in the last 10 minutes. Otherwise the warning goes out now and nothing is closed, so the next round can close it once it has been seen.

Warnings go out ahead of that too, at most one per app every 2 minutes, and name whatever would be closed first: an app in front to blame, at once; otherwise once memory pressure reaches a tenth of the time with less than a tenth of memory left, unless the app would be one in the background while something is fullscreen. Warnings are critical notifications, which show over fullscreen windows. Roof only answers once it has shown one, and only that answer counts as warned.

The notice names the window of the process using the most memory in the unit, or the nearest process above it that has a window, so closing Steam's unit while a game runs says the game was closed. When the kernel's OOM killer ends a unit, Roof names it from the windows that closed with it.

systemd-oomd can't take part: it can't tell which app is in front, and its preferences are ignored for cgroups that aren't owned by root, which every app's is. Its swap rule would also act on swap that `luft-swap` is about to grow. So it's masked, and with it gone the kernel's OOM killer is what's left when memory really runs out, with Kestrel at `OOMScoreAdjust` −900 and the session services at −800.

## Testing

`cargo test -p luft-swap` covers growing and shrinking, which drives count as encrypted and the swap header, and `cargo test -p luft-settings memory` covers growth, the order and protection. `os/vm/check.py memory` runs all of it on an installed, encrypted VM with little memory.
