---
title: Virtual machines
description: How Luft runs virtual machines, starts them in seconds and lets agents drive their own.
sidebar:
  order: 10.6
---

Terrarium and `luft machines` run virtual machines through one session service. It starts QEMU for each machine, keeps machines asleep, in snapshots and as copies, and decides who may do what to which machine.

## The service

`luft-machines`, in `services/machines`, owns `com.lantharos.Machines1` on the session bus. It starts when something first calls it and quits once no machine runs, nothing is being prepared and no app watches. Machines and their settings are JSON strings in the shapes `packages/system/machines` defines.

| Method | Does |
| --- | --- |
| `Machines()`, `Machine(id)` | Every machine, or one: state, owner, what it's running, its limits and what it uses, snapshots and how far along preparing it is |
| `Create(machine)`, `Change(id, change)`, `Delete(id)` | Make, change and delete machines; `Create` returns the new id |
| `Start`, `Stop(id, force)`, `Restart`, `Pause`, `Resume`, `Sleep` | Run a machine; `Start` wakes one that sleeps, and stopping a sleeping one with `force` drops what it had running |
| `Snapshot(id, name)`, `Restore(id, snapshot)`, `DeleteSnapshot`, `SnapshotPicture`, `SnapshotScreen` | Keep a machine as it is, with what's running, and go back to it |
| `Fork(id, name)` | Copy a machine, even while it runs |
| `ForkSnapshot(id, snapshot, name)` | Make another machine from a snapshot |
| `OpenDisplay(id)` | A peer D-Bus connection to the machine's `org.qemu.Display1` |
| `Watch()`, `Unwatch()`, `Thumbnail(id)` | Small pictures of running machines, kept fresh while someone watches. One that turned its screen off keeps its last picture |
| `Screenshot`, `Type`, `Press`, `Click`, `Move` | The machine's screen, keyboard and pointer |
| `Run(id, command, stdin, stdout, stderr)`, `CopyIn`, `CopyOut`, `WaitReady` | Commands and files inside Luft and Windows machines, through their guest agent |
| `Apps(id)`, `Launch(id, app)` | The apps installed in a Windows machine, with their icons, and opening one, starting or waking the machine first |
| `OpenSeamless(id)` | The guest's window stream and the memory it shares, for showing a Windows machine's windows on the desktop |
| `WatchWindows(id, target)` | A Windows machine's windows as they open, move, change, close and come to the front, one JSON event per line |
| `SetActivity(id, text)` | What an agent is doing in its machine, shown beside it |
| `TakeOver(id)` | Makes an agent's machine yours |
| `Host()` | What this computer can give a machine: memory, processors, 3D graphics and the Luft images built on it |
| `Grant(caller, id, action, detail)` | Lets a program do one thing to one of your machines, once; only the desktop calls it |

It emits `Changed(id, machine)`, `Removed(id)` and `ThumbnailChanged(id)`.

Terrarium comes from schelf.store and the service with Luft, so they can be different versions. The `Version` property counts up with every change to the interface or the shapes that an older Terrarium or service can't follow, and it's `VERSION` in `packages/system/machines`. Terrarium compares it with its own before anything else and, when they differ, says whether Luft or Terrarium is the one to update. Raise `[luft] minimum` in Terrarium's `App.toml` with it, so Schelf doesn't offer that release to an older Luft.

## Machines

Each machine is a folder in `~/.local/share/luft-machines/machines` with its settings in `machine.toml`, its drive as a qcow2 overlay, its firmware variables and its snapshots. Copies, forks and snapshots clone files with reflinks, so they take no time or room until they change, which needs a Btrfs or XFS home.

A disc or image you choose in Terrarium reaches it through the document portal, as a path only its sandbox has. `Create` and `Change` ask the portal where the file really is and keep that, so QEMU reads it directly and it's still there after Terrarium closes.

QEMU runs with KVM, the host's processor, virtio devices, memory from a memfd, drives through io_uring on an iothread and sound through PipeWire. Its screen goes over QEMU's D-Bus display in memory QEMU shares, so only what changed is uploaded to the graphics card. An accelerated machine draws on the graphics card itself, and its buffers are shared, never copied. It gets hardware Vulkan devices through Venus. QEMU leaves out Mesa’s software Vulkan device, Lavapipe. QEMU can’t save a running Venus device, so accelerated machines only start and stop. Luft asks the kernel to back that memory with huge pages where QEMU asks for them, which saves the processor most of its address lookups.

On a Luft host, Virgl and Venus negotiate a buffer layout so a Luft guest can pass Chromium’s OpenGL frames directly to Kestrel. On hosts that don’t advertise this support, Sabine uses shared memory for the handoff. Chromium can still draw through Virgl, and the desktop keeps using hardware Vulkan.

Each machine's processes run in their own `luft-machine-<id>.scope`, started there through `systemd-run`, so all the memory a machine touches counts against it and a machine keeps running when the service quits or restarts. The service takes it up again from its QMP socket in `$XDG_RUNTIME_DIR/luft-machines`. The QMP connection closing is how the service learns a machine stopped; nothing is polled.

When you sign out, restart or shut down, the user's systemd stops the service before it stops the scopes, and the service puts every running machine to sleep at the same time. Machines that can't sleep because they have accelerated graphics are shut down as their power button would. `luft-machines.service` gets 150 seconds for this and `user@.service` 180.

## Sharing the processors and memory

Machines share the computer the way apps do instead of holding a fixed part of it. A Linux machine sees all of the computer's threads and a Windows machine one per physical core, as cores of one socket, and idle virtual processors halt in KVM and cost nothing. Windows spins on locks held by processors the computer isn't running at that moment, so with one per thread it slows down whenever the desktop is busy. Its scope has a CPU weight of 20 against an app's 100, so the desktop always wins when both want time. A processor limit sets the scope's `cpu.max`, and changing it applies to a running machine at once.

A machine's memory is all but an eighth of the computer's, at least 4 GB less, unless it's limited. It's a memfd that only takes pages as the guest touches them, and sleep and snapshots save only those. Luft and disc machines get a virtio balloon with free page reporting, which gives back every page Linux frees, so memory a Luft machine stops using returns to the computer within a second or two. A machine started from a warm template maps the template's memory privately, so machines from the same template share every page none of them changed, and a page the guest frees just drops the machine's own copy of it.

Windows zeroes all the memory it sees as it starts, so it gets Hyper-V's dynamic memory instead, served by `hv-balloon` and the driver built into Windows. It starts with 4 GB, 8 GB while it installs, and the rest of its memory is hot-added only as it needs it. Windows says what it has committed and has available each second, and the service keeps it at what it needs plus a fifth, at least a gigabyte: more at once, less after 15 seconds of needing less, ballooned away. Its unattended install turns off prefetching, so Windows doesn't fill spare memory with files it might read.

The service also listens to the kernel's memory pressure through a trigger on `/proc/pressure/memory`, which wakes it only when tasks stall on memory. While the computer is short, Windows machines are held to what they need plus a twentieth, and Luft machines' balloons are inflated to what they use, with the balloon driver's statistics, which makes Linux drop cache it could read again. Twenty seconds without stalls lets them grow again.

**Reserve memory** makes the machine's memory exactly the amount set, preallocated before it starts, from the kernel's 2 MB huge pages when enough are set aside and otherwise with the scope's swap turned off, so it's never swapped out. Such a machine has no balloon.

| Method | Does |
| --- | --- |
| `Change(id, {"limits": …})` | Sets a machine's memory, `shared`, `capped` or `reserved` with an amount in MB, while it's off, and its processor limit at any time |

While an app watches, the service reads each running machine's CPU time and its anonymous and shared memory, leaving out page cache it shares with other machines, from its scope every few seconds and puts them in the machine's `usage`.

## Sleep, snapshots and copies

Sleeping pauses the machine and saves its memory and devices to one file with QEMU's mapped-ram format over several channels, then stops it. Waking starts QEMU waiting for that file, loads it and carries on, in about a second. Memory only loads into the hardware it was saved on, so the version of QEMU's machine type, the processors, the memory a machine started with and its graphics are written next to it, in `sleep-setup.toml`, and waking uses those rather than the machine's current settings. A machine that slept through an update of QEMU, or a snapshot from before you changed the memory limit, still wakes. Snapshots of a running machine do the same without stopping it, and a fork of a running machine is a snapshot that becomes a sleeping machine of its own.

A machine that starts fresh every time runs on `run.qcow2`, an overlay over its own drive that goes when it shuts down. Windows installs onto the machine's own drive first and starts fresh from the next start on. Copies and snapshots of a machine take every drive in its folder that the copied one grows from, so deleting the original never breaks them.

## Luft machines

A machine made from a Luft image doesn't install anything when it's made. The first machine of an image installs it once: a helper machine started from the image's own kernel runs the image's installer onto an empty drive, with an account whose password the machine shows. Later machines grow from that drive. Each new machine asks the registry for a newer image first and keeps the one on this computer when there's none or it can't be reached. Deleting a machine removes the templates no other machine grows from, and deleting the last Luft machine removes the installed images too. When preparing a machine fails, starting it tries again.

Then the service boots the installed system once, types the account's password at the login screen, waits until the desktop is up, and saves it as it runs into a warm template. If the desktop doesn't come up, there's no template and machines of that image start from cold. A machine made from a template maps the template's memory privately and only loads its devices, so it is at its desktop in a few seconds and shares every page it doesn't change. A template is made for one amount of memory, number of processors and version of QEMU's machine type. A machine starts from it only while its own drive is still the template's: on its first start, or on every start when it starts fresh every time.

The guest agent, `luft-guest`, is in every Luft image and only starts inside a virtual machine. It listens on vsock port 7100 and runs commands, copies files and opens a virtio port once the desktop is up, which is how the service knows a machine is ready. The host proves itself with a token it gives the machine through QEMU's firmware configuration each time the machine starts or wakes.

## Windows machines

A Windows machine installs itself. When it's made, the service downloads Windows 11 from Microsoft's download page, the way the page itself does in a browser, in the language Luft is set to, or uses a disc you chose. Alongside, it downloads Fedora's virtio-win drivers at a version whose checksum it knows. Both stay in `~/.cache/luft-machines`, so later machines download nothing, and an earlier Windows disc is used when Microsoft won't hand out a new one. Two machines that need the same file share one download, deleting a machine stops its own, and a download that was cut off goes on only if the server still has the same file.

The service then builds a small install disc: an answer file, the drivers in the folder Windows Setup loads them from, and what first sign-in installs. The answer file partitions the drive, picks Windows 11 Pro, skips every setup screen and the network requirement, turns off advertising, suggestions and telemetry as far as Windows allows, and makes a local administrator named after your account that signs in by itself. Language, formats, keyboard layouts and time zone are Luft's. At first sign-in it installs the virtio guest tools, QEMU's guest agent and `luft-guest-windows`, and turns off hibernation and sleep, which the machine's own sleep replaces. Once the guest agent answers, Windows is installed and both discs are gone.

The machine runs on the same virtio devices as Luft, with Hyper-V's enlightenments, so Windows asks the hypervisor instead of polling timers and spinning, an invariant clock at the host's rate that survives sleep and wake, hardware interrupt virtualization where the processor and KVM have it, one socket with all its cores, Secure Boot with Microsoft's keys, unless the machine has 3D graphics, and a TPM from swtpm.

`luft-guest-windows`, in `services/machines/windows`, is the guest agent for Windows. It runs as the `LuftGuest` service on the same vsock port and protocol as `luft-guest`, so `luft machines exec`, `cp` and `wait-ready` work the same, with paths written as `/C:/Users/…`, and runs commands as SYSTEM or as whoever is signed in. Windows reads its machine's SMBIOS tables once as it starts, so the token it checks is a per-machine one in an SMBIOS OEM string that stays the same across sleep and wake. For apps and windows it starts itself in the signed-in session: apps come from the Start menu's list with their icons as PNGs, and windows are followed through accessibility events with their position, title, app and stacking order.

## 3D graphics in Windows

A Windows machine made with 3D graphics gets the same Venus graphics card as an accelerated Luft machine, with a WDDM driver from [vgpu3d](https://github.com/fastchain/vgpu3d): a kernel driver from virtio-win's 3D branch, Vulkan from Mesa's Venus, Direct3D 10 and 11 through DXVK, Direct3D 12 through vkd3d-proton and OpenGL through Zink, for both 64-bit and 32-bit apps. The `vgpu3d` image part builds all of it from pinned sources in a Debian container pinned by digest, with Microsoft's WDK and SDK from NuGet checked against their hashes, and stores the drivers in `/usr/share/luft-machines/windows/graphics.zip`. Windows extracts the archive from the install disc before signing the driver. This step works offline.

The driver isn't signed by Microsoft, so Windows loads it only in test mode. The machine starts from firmware with Secure Boot available but no keys enrolled, which leaves Secure Boot off, and first sign-in turns test signing on, makes a signing key inside the machine, signs the driver and its catalog with it, trusts its certificate and throws the key away. virtio-win's display driver isn't installed, so the 3D driver is the machine's only one. After a restart, the driver asks Venus how much memory the graphics card has and reports it to Windows as the adapter's own.

QEMU can't save a machine whose graphics card it shares, so these machines don't sleep and their snapshots keep only the drive. Luft's QEMU carries [two patches](https://github.com/Lantharos/Luft/tree/main/os/image/patches/qemu) for them: one reads the screen back from the graphics card for screenshots and thumbnails, the other keeps QEMU running when Windows resets the graphics card while Terrarium shows it.

The screen of these machines arrives bottom row first, in a buffer QEMU marks as inverted, and Terrarium turns it upright as it draws it, without a copy.

3D graphics are still experimental. The driver refuses to start after Windows didn't start cleanly, and Windows then falls back to its basic display until the next clean restart.

On an RTX 3060 at 1024×768, compared with the same machine on Windows' basic display adapter:

| | 3D graphics | Basic display adapter |
| --- | --- | --- |
| Idle desktop | 8% of one core | 4% of one core |
| A Direct3D 11 test scene, synced to the display | 57 frames a second, 66% of one core | 36 frames a second, nearly four cores |
| The same scene as fast as it goes | 414 frames a second, one core | 36 frames a second, nearly four cores |
| Vulkan | Venus, Vulkan 1.4 | none |

A Direct3D window shown as a desktop window runs at 74 frames a second, with QEMU at 71% of one core and `luft-seamless` under half a percent.

## Windows apps as windows

With a Windows machine's `seamless` setting on, each of its windows is a window of the desktop: its own taskbar entry with the app's icon, in Alt+Tab, tiled and snapped like any other, with Windows' own desktop and taskbar never shown. Its apps are in Start too, and opening one starts or wakes the machine first.

Every Windows machine shares 512 MB of memory with the computer, a file in its runtime folder that QEMU maps into the machine as an `ivshmem` device, with Red Hat's signed driver installed alongside the virtio drivers. Inside, `luft-guest-windows` follows the windows and captures each one with Windows.Graphics.Capture, copying only what changed into one of two pictures per window in that memory. On the computer, `luft-seamless`, started for the machine as `luft-seamless@<id>.service` once its guest agent answers, gets the guest's stream and the memory from `OpenSeamless` and hands the pictures to the desktop as `wl_shm` buffers straight out of the shared memory, so a frame is copied once inside Windows and never again.

Pictures only flow while the desktop wants them. The helper asks for a window's next picture when the desktop's frame callback says it was shown, and the guest sends at most one per request; a window that's covered, minimized or on another workspace gets no frame callbacks, so nothing is captured or copied for it, and Windows stops capturing a window nobody asked about for a second.

| | Windows | The computer |
| --- | --- | --- |
| A still window | nothing | nothing |
| A window animating at 30 frames a second | about 2% of one processor | under half a percent of one core |
| A covered or minimized window | nothing | nothing |

A key reaches the window and its new picture is back on the desktop in under 40 milliseconds.

Each window is a toplevel whose content is a subsurface, with a few transparent pixels around it to grab for resizing. Menus, tooltips and other windows that belong to one are popups placed where Windows put them. A press on a window asks Windows what is under the point, so its title bar moves the window, its edges resize it and its own buttons minimize, maximize and close it. Keys go in as scancodes, so the machine's keyboard layout applies, with keys right next to a modifier changing spaced a few milliseconds apart because Windows apps read the modifiers' state late. Focus follows both ways, the pointer takes Windows' cursor, the clipboard's text goes both ways, and closing a window asks Windows to close it. Windows takes the desktop's scale, to the nearest of its own steps of 25%, so its text is drawn sharp at the size it's shown.

`luft machines seamless <machine> on` turns it on.

## Agents

Terrarium and the helper that shows Windows' windows on the desktop do anything to any machine. Every other program outside a sandbox counts as an agent, `luft machines` in a terminal and a Terrarium you run from its source included, and no other app in a sandbox gets an answer. A machine an agent makes is that agent's: it may drive, change and delete it without asking. Stopping, deleting, changing, restoring or copying one of your machines, running a command, reading or writing a file or opening an app in it, and seeing its screen each need you to approve them. luft asks the desktop, which shows what the agent asked for and, once you approve, calls `Grant` for exactly that one call from that program, valid for two minutes. For a command, that covers its arguments, the account it runs as, its folder, its environment and whether it gets any input, which the prompt mentions but can’t show.

### What this keeps out

The service knows Terrarium by its [sandbox](/inside/security/identity/#three-kinds-of-caller): `com.lantharos.terrarium` is the app ID in the `.flatpak-info` its AppImage sandbox gave it, and only an app that declared `com.lantharos.Machines1` gets through the sandbox's bus proxy. A Terrarium you gave full access runs outside a sandbox, so it's one more program of yours and needs approval like an agent.

- It keeps other sandboxed apps away from your machines. They can't name themselves Terrarium or reach the service.
- It makes an agent that works through the service ask before it touches your machines.
- It doesn't stop a program running as you that means harm. Your machines' drives in `~/.local/share/luft-machines` and QEMU's sockets in `$XDG_RUNTIME_DIR/luft-machines` are your files, so such a program can use them without the service, and it can start a sandbox that says it's Terrarium.

Keep a program you don't trust in a sandbox or in a machine of its own.
