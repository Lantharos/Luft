# luft-machines

The session service that runs virtual machines: Luft from any image, Windows and anything that starts from a disc. Terrarium and `luft machines` talk to it through the [luft-machines crate](../../packages/system/machines); [Virtual machines](https://docs.luft.computer/inside/system/machines/) explains how it works.

`luft-machines` owns `com.lantharos.Machines1` (see `packages/dbus/introspection/luft-machines-service`) and quits once no machine runs and nobody calls. Each machine's QEMU runs in its own `luft-machine-<id>.scope`, so machines keep running across restarts of the service. Machines live in `~/.local/share/luft-machines`.

`guest` is `luft-guest`, the agent inside Luft machines that runs commands, copies files and says when the desktop is up. It only starts inside a virtual machine.

| File | Goes to |
| --- | --- |
| `data/com.lantharos.Machines1.service` | `/usr/share/dbus-1/services/` |
| `data/luft-machines.service` | `/usr/lib/systemd/user/` |
| `guest/data/*.socket`, `*.service` | `/usr/lib/systemd/system/` |
| `guest/data/luft-guest.cil` | `/usr/share/selinux/packages/luft/` |

`cargo test` here covers firmware choice, keyboard and pointer input, screen pictures, approvals and machine settings.
