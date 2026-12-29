# luft-swap

Swaps memory to files on Luft's encrypted storage, behind zswap, and sizes them as needed: 4 GB to start, 4 GB more whenever less than 2 GB of swap is left, up to the size of memory, and never into the last tenth of the drive (at least 4 GB, at most 20 GB). A file added this way goes again once it has held less than 256 MB for five minutes and the rest of swap would still have 3 GB free, or at once when the drive runs short of space. That storage opens once someone signs in. Until then, and for as long as the computer has no owner or runs from the live USB, it uses zram instead: as much as the computer has memory, at most 8 GB, compressed with zstd.

The files live in `/var/swap`, a folder on the machine volume, labelled `swapfile_t`. trustd makes the folder when that storage opens. `luft-swap prepare` labels it, or sets up zram, before the sandboxed service starts.

| File in `data` | Goes to |
| --- | --- |
| `luft-swap-prepare.service` and `luft-swap.service` | `/usr/lib/systemd/system/` |
| `luft-swap.cil` | `/usr/share/selinux/packages/luft/` |

`cargo test` here covers when swap grows and shrinks, which drives count as encrypted and the swap header. [Memory](https://docs.luft.computer/inside/system/memory/) explains the design, and `vm/run.sh` checks zram on a drive nobody owns yet and on the live USB, then runs `os/vm/check.py memory` on an encrypted install under real memory pressure.
