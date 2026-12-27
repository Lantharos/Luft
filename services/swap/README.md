# luft-swap

Swaps memory to files on the encrypted drive, behind zswap, and sizes them as needed: 4 GB to start, 4 GB more whenever less than 2 GB of swap is left, up to the size of memory, and never into the last tenth of the drive (at least 4 GB, at most 20 GB). A file added this way goes again once it has held less than 256 MB for five minutes and the rest of swap would still have 3 GB free, or at once when the drive runs short of space. Without an encrypted drive to swap to, such as on a drive without encryption or the live USB, it sets up zram instead: as much as the computer has memory, at most 8 GB, compressed with zstd. With encrypted homes it starts with zram too and changes over once someone has signed in.

The files live in `/var/swap`, a btrfs subvolume of its own or a folder on the machine volume, so they never end up in a snapshot, labelled `swapfile_t`. `luft-swap prepare` makes and labels the folder, or sets up zram, before the sandboxed service starts.

| File in `data` | Goes to |
| --- | --- |
| `luft-swap-prepare.service` and `luft-swap.service` | `/usr/lib/systemd/system/` |
| `luft-swap.cil` | `/usr/share/selinux/packages/luft/` |

`cargo test` here covers when swap grows and shrinks, which drives count as encrypted and the swap header. [Memory](https://docs.luft.computer/inside/system/memory/) explains the design, and `vm/run.sh` checks zram on a drive without encryption and on the live USB, then runs `os/vm/check.py memory` on an encrypted install under real memory pressure.
