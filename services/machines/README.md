# luft-machines

The session service that runs virtual machines: Luft from any image, Windows and anything that starts from a disc. Terrarium and `luft machines` talk to it through the [luft-machines crate](../../packages/system/machines); [Virtual machines](https://docs.luft.computer/inside/system/machines/) explains how it works.

`luft-machines` owns `com.lantharos.Machines1` (see `packages/dbus/introspection/luft-machines-service`) and quits once no machine runs and nobody calls. Each machine's QEMU runs in its own `luft-machine-<id>.scope`, so machines keep running across restarts of the service. Machines live in `~/.local/share/luft-machines`.

`guest` is `luft-guest`, the agent inside Luft machines that runs commands, copies files and says when the desktop is up. It only starts inside a virtual machine. `windows` is `luft-guest-windows`, the same for Windows machines, built for `x86_64-pc-windows-gnu` and put on the install disc of each new Windows machine. `seamless` is `luft-seamless`, which shows a Windows machine's windows as windows of the desktop.

| File | Goes to |
| --- | --- |
| `data/com.lantharos.Machines1.service` | `/usr/share/dbus-1/services/` |
| `data/luft-machines.service`, `data/luft-seamless@.service` | `/usr/lib/systemd/user/` |
| `guest/data/*.socket`, `*.service` | `/usr/lib/systemd/system/` |
| `guest/data/luft-guest.cil` | `/usr/share/selinux/packages/luft/` |
| `data/luft-machines.tmpfiles` | `/usr/lib/tmpfiles.d/luft-machines.conf` |
| `luft-guest-windows.exe` | `/usr/share/luft-machines/windows/` |
| `windows/data/graphics.ps1` and the `vgpu3d` image part | `luft/` on the install disc of Windows machines with 3D graphics |

`cargo test` here covers firmware choice, keyboard and pointer input, screen pictures, approvals, machine settings and Windows' answer file and regional settings.
