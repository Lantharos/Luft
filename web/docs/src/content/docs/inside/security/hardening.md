---
title: Hardening
description: The kernel settings, consoles, USB protection, crash handling and service sandboxes that narrow what an attacker can reach.
sidebar:
  order: 6
---

Beyond the signed startup and the encrypted homes, Luft closes the smaller ways into a running computer. Each measure here was chosen because it costs nothing noticeable and breaks nothing Luft ships: games and their anti-cheat, containers, Waydroid and debuggers keep working.

## Kernel settings

The image adds these to Fedora's defaults, as `sysctl` settings in `/usr/lib/sysctl.d/60-luft-hardening.conf` and on the signed kernel command line:

| Setting | Why |
| --- | --- |
| `kernel.kptr_restrict=2` | Kernel addresses in `/proc` read as zero for everyone, so a leak can't aim an exploit. A profiler that needs them can lower it for the session |
| `kernel.unprivileged_bpf_disabled=1` | Only root loads eBPF programs, and this can't be turned back until the next start |
| `net.core.bpf_jit_harden=2` | Constants in compiled BPF programs are blinded, so a filter can't smuggle machine code into the kernel |
| `kernel.yama.ptrace_scope=1` | A program can only trace programs it started itself, so one of yours can't attach to Kestrel or an app after the fact and act in its name. Attaching a debugger to a running program needs `sudo` |
| `dev.tty.ldisc_autoload=0` | A program without privileges can't make the kernel load a rarely used line discipline, a recurring source of kernel bugs |
| `lockdown=integrity` | Even root can't write kernel memory or load unsigned code into the kernel |
| `sysctl.kernel.kexec_load_disabled=1` | Nothing can replace the running kernel behind Secure Boot's back |
| `slab_nomerge`, `init_on_alloc=1`, `randomize_kstack_offset=on` | Separate memory pools per object type, zeroed allocations and a shifted kernel stack per system call. Fedora builds these in; naming them keeps them if a default changes |
| `page_alloc.shuffle=1` | Free pages are handed out in shuffled order, so heap layouts are harder to predict |
| `vsyscall=none` | Removes a fixed-address page only programs built before 2012 call into |

`kernel.perf_event_paranoid` stays at Fedora's 2, since 3 needs a kernel patch Fedora doesn't carry. User namespaces, CPU mitigations and zeroing memory on free stay as Fedora has them: changing them would cost speed or break sandboxes, containers and debuggers.

With Secure Boot off, SushiBoot starts the kernel without `lockdown=integrity`, so drivers you build yourself load and nothing is locked down against the computer's owner. The IOMMU and kexec settings apply either way.

## Games with anti-cheat

Easy Anti-Cheat for Linux, and others like it, only let a game run when the computer can show it started the way its maker intended. Luft meets each of Epic's requirements by default:

| Requirement | How Luft meets it |
| --- | --- |
| Signed kernel and drivers | The kernel is in the signed startup image, Fedora signs its drivers and Luft's key signs NVIDIA's |
| TPM 2.0 | Used when the computer has one |
| Secure Boot with well-known keys only | Only Fedora's shim, Luft's key and shim's own key. Any other key added to shim counts against it, since shim trusts those for drivers too |
| Measured startup | The firmware measures shim, SushiBoot and the startup image into PCR 4, shim the Secure Boot state into PCR 7, SushiBoot `loader.conf` into PCR 5 and any command line it passes into PCR 12, and the startup image's stub itself into PCR 11 |
| IOMMU on, without passthrough | `intel_iommu=on iommu.passthrough=0`; AMD's is on by itself |
| Kernel lockdown in integrity mode, and kexec off | Set on the signed command line |
| The BPF security module | Part of Fedora's kernel |

`trustctl anti-cheat` lists each requirement as trustd sees it, so it works without sudo: only root can read the firmware's measurements and Fedora's shim, whose built-in key doesn't count as one someone added. [Security](/system/security/#games-with-anti-cheat) covers what people see, including removing other keys from shim.

## Text consoles

A login on a text console, on another virtual terminal or a serial port, is a second way in that skips everything the login screen enforces. So text consoles only start while Developer tools is on. `getty@`, `kmsconvt@` and `serial-getty@` each carry an `ExecCondition=` that reads the switch from a file only root can write. logind starts a console each time someone switches to an empty virtual terminal, so the condition is checked every time; with the switch off, the terminal stays blank and switching back returns to the screen that was there. Turning the switch off also stops the consoles that run, which ends a sign-in there.

systemd only adds a serial console for one named on the signed kernel command line, a virtual machine's own console, or credentials, which it also takes from the firmware's SMBIOS strings on real hardware, so the condition covers serial ports too. The debug shell on the ninth console is masked. [Rescue](/inside/system/recovery/#rescue) opens a terminal only after someone signs in by the login screen's rules, and the screen that says Luft couldn't start opens none.

## USB protection

portguard (`com.lantharos.UsbProtection1`) decides which new USB devices connect, with the kernel's own authorization: `authorized_default` and `interface_authorized_default` per bus, and `authorized` per device and per part of a device. Nothing is switched off at the port, and a mode that lets everything in costs nothing. It isn't meant to run alongside USBGuard. Its one setting, `Mode`, is `off`, `while-locked` (the default), `no-drives` or `known-only`, kept in `/var/lib/portguard/mode`; each but `off` also holds devices back while locked.

### While locked

While the screen is locked, and at the login screen, new USB devices wait until someone unlocks.

- Hubs, and keyboards and mice that say so themselves with USB's boot protocol, connect right away, so the password can always be typed. For a device with several parts, only those parts connect: storage, network, serial, audio, vendor-specific and every other input part, security keys among them, wait. A gadget that poses as a keyboard and a network adapter at once gets only its keyboard, and the many drivers for special input devices stay out of reach of whoever holds the locked computer.
- A dock plugged in while locked brings buses of its own, so the kernel's policy for new buses is set to hold as well while locked, and put back at unlock. Those buses connect themselves as part of the computer, and only what's plugged into them waits.
- A device that switches to a different set of parts while locked, as a phone does once it trusts the computer, keeps its connected parts, and the new ones wait like those of a new device.
- At unlock, everything that waited connects, Roof names it in a notification, and each device that waited as a whole is announced again as if just plugged in, so what sets devices up, such as printer setup, sees it. A device whose new parts waited isn't announced again, since that would switch it back. An iPhone that waited isn't handed to `usbmuxd` until it connects, so it pairs at unlock instead of being left half set up.
- Roof's guard says when the screen locks and unlocks with `SetLocked` on `com.lantharos.UsbProtection1`, following the compositor's own `kestrel_lock_manager_v1`, which also says so to a guard that starts while the screen is locked. The service only believes that the screen is unlocked from the guard itself, installed with the system and running in the desktop's own unit of the person whose session is on screen ([Who an app is](/inside/security/identity/)). logind's lock hint, which any program in the session may set, plays no part. A desktop counts as locked until its shell says otherwise, and again the moment that shell leaves the bus, so a shell that crashes while locked lets nothing in. A text console has no lock screen, so whoever signed in there counts as unlocked.
- Devices plugged in before the computer starts connect before portguard runs, so `portguard-early` in the startup image holds them back once the system is mounted. Each device connected while someone is signed in is remembered in `/var/lib/portguard/seen` by its identity and port, the latest 256 of them. At start, a device that is neither remembered nor trusted, nor built in, keeps only what would connect at the login screen; its other parts wait for the first unlock, where they connect and are named like any that waited. A drive that is in use, with a partition mounted or opened by an encrypted volume, stays, so Luft can run from a USB drive. Remembered devices connect whole, so a Bluetooth adapter or a sound card someone relies on at the login screen keeps working after a restart. Copying a remembered device's identity and plugging it into the same port gets past this, as it does for trusted devices.
- Stopped on purpose, the service lets everything that waited connect, except in `known-only`, where new devices wait until it is back. When it fails, what waited keeps waiting, and systemd starts it again a second later.

### No USB drives

`no-drives` keeps `interface_authorized_default` at 0 on every bus, so each part of a new device waits until portguard has looked at it. Parts of the mass storage and still image classes, and vendor-specific parts that call themselves MTP, stay out; everything else connects. It goes by what a device says it is, so a gadget that claims to be only a keyboard gets in.

### Only known devices

`known-only` keeps `authorized_default` at 0, so a new device isn't even configured until portguard lets it in. A device counts as known when:

- it is wired inside the computer: the kernel's `removable` attribute, which comes from the firmware's description of the port, says `fixed` for it and for every hub on the way, so a hub that only claims its own ports are fixed proves nothing; or
- it is in `/var/lib/portguard/trusted` with the same vendor and product IDs, serial number and set of interface classes, in the same port. A port is named after the controller's PCI path and the port numbers down to the device, with a USB 3 port named after its USB 2 half, so a device is the same whichever speed it connects at. Anyone can make a device that copies another's IDs and serial, so the port is what makes the entry worth anything.

Switching to `known-only` trusts every device connected at that moment. Any other device waits, disconnected, in `Waiting`. While the computer is unlocked, portguard asks about each in turn with polkit's `com.lantharos.usb-protection.allow-device`, which needs an administrator's password every time, for the session on screen, so the prompt comes from Kestrel. The device stays unauthorized while the prompt is open, so a keyboard can't type its own approval. Approving trusts the device in that port, but only if it is still the same enumeration (its device number) saying the same about itself; one swapped in meanwhile is asked about anew. A device that was declined isn't asked about again until the computer restarts; Settings can still allow it with `Allow`. `Forget` takes a device off the list, and it stays connected until it is unplugged. Only devices that waited are ever asked about: switching modes never disconnects anything.

### From the start

The kernel's command line is part of the signed startup image, the same on every computer, so it can't hold `usbcore.authorized_default=0` for only the computers that chose `known-only`. Instead, `portguard-early` runs in the startup image right after the system disk is open and mounted, before the switch to the installed system. In `known-only` it sets every bus, and buses that appear later, to hold new devices, and disconnects every device that is neither built in nor trusted where it is, hubs before what's plugged into them; in `no-drives` it holds new parts and disconnects drives. What is plugged in from then on waits until portguard starts.

Until the system partition is mounted, every device works, because the list of trusted devices is kept there and the startup image has nowhere else to keep it. That partition [isn't encrypted](/inside/security/encrypting/): USB protection's mode and lists, the firewall's open ports and the remote login choices are all on it, so someone who takes the drive out can change them.

### Thunderbolt

Thunderbolt and USB4 devices that tunnel PCIe are approved by boltd, which connects new ones by itself when the computer's IOMMU protects memory. In `known-only`, portguard sets boltd's `AuthMode` to `disabled` at each sign-in and whenever boltd starts, and writes the device's `authorized` itself, by the same rules: its vendor and device IDs and unique ID, in the same place in the Thunderbolt tree, or an administrator's approval. Other modes give it back to boltd. A computer whose firmware sets the security level to `none` or `dponly` connects devices before any program could decide, so only its IOMMU protects it. USB devices behind a Thunderbolt dock are on a USB bus of their own and follow the USB rules.

### Rescue

A desktop whose only keyboard is no longer known could not be used. The Rescue profile of the startup image starts with `systemd.unit=sushi-rescue.target` on its signed command line, which no other boot can claim with Secure Boot on, and both `portguard-early` and `portguard` have `ConditionKernelCommandLine=!systemd.unit=sushi-rescue.target`, so nothing is held back there. Everyone's homes stay locked in Rescue until [they sign in](/inside/system/recovery/#rescue), so a device that connects there reaches no more than someone at the computer with a USB stick does.

## Changing files that aren't yours

Rover and Barometer run as you, so they can't change the system's files or another person's, or stop their programs. When you ask for that, they call `files` (`com.lantharos.Files1`), a service that runs as root only while it has work. It can copy, move, rename, delete and trash items, make a file or folder, and signal or reprioritise processes, and nothing else: there is no way to hand it a command to run.

Every call is checked with polkit. The prompt says what is about to happen, such as Delete “/etc/fstab” for good, with the path or process name as the service sees it, and polkit rules can decide on the same details (`operation`, `path`, `target`, `count`, `processes`). The password covers exactly the call the prompt described: the next change asks again, so a program can't get one harmless change approved and make others on its back. One action is one call, so moving a hundred files into a system folder asks once, with a prompt that counts them. Only someone at the computer itself can be asked; network sessions, background sessions and a locked screen get nothing.

It opens each folder on the way without following links and treats each item as what it is, so a link slipped in meanwhile can't point it elsewhere. Nothing is replaced or merged into: a copy or move whose target exists fails, and one that fails halfway removes only what it made. Copies belong to the owner of the folder they land in and lose setuid and setgid. Processes are named by number and start time, so a reused number is left alone.

## The login screen's pictures

The pictures on the login screen are chosen by each person, and the service that keeps them for the login screen runs as root. It never decodes a picture itself: it hands the open file to a child process that gives up every system call except those for memory, threads and writing its output, decodes, and writes back a JPEG of at most 64 MB within a minute. A picture made to break the decoder ends up in a process that can't open, send or start anything.

## Service sandboxing

Each of Luft's services runs with only what it needs: a read-only view of the system with write access to its own folders, no network, devices or capabilities it doesn't use, and a filter on its system calls. Services that hand their sandbox on to programs they start, such as cloud drives and `luft-settings`, or that start containers, keep fewer of these limits so those programs keep working.

`systemd-analyze security` scores how exposed each service is, and the repository records that score for every one. The checks fail when a service scores worse than recorded or a new one has none, so a change that loosens a sandbox has to say so ([Testing](/inside/testing/)).
