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
| `Machines()`, `Machine(id)` | Every machine, or one: state, owner, what it's running, hardware, snapshots and how far along preparing it is |
| `Create(machine)`, `Change(id, change)`, `Delete(id)` | Make, change and delete machines; `Create` returns the new id |
| `Start`, `Stop(id, force)`, `Restart`, `Pause`, `Resume`, `Sleep` | Run a machine; `Start` wakes one that sleeps |
| `Snapshot(id, name)`, `Restore(id, snapshot)`, `DeleteSnapshot`, `SnapshotPicture` | Keep a machine as it is, with what's running, and go back to it |
| `Fork(id, name)` | Copy a machine, even while it runs |
| `OpenDisplay(id)` | A peer D-Bus connection to the machine's `org.qemu.Display1` |
| `Watch()`, `Unwatch()`, `Thumbnail(id)` | Small pictures of running machines, kept fresh while someone watches |
| `Screenshot`, `Type`, `Press`, `Click`, `Move` | The machine's screen, keyboard and pointer |
| `Run(id, command, stdin, stdout, stderr)`, `CopyIn`, `CopyOut`, `WaitReady` | Commands and files inside Luft machines, through their guest agent |
| `SetActivity(id, text)` | What an agent is doing in its machine, shown beside it |
| `TakeOver(id)` | Makes an agent's machine yours |
| `Grant(caller, id, action, detail)` | Lets a program do one thing to one of your machines, once; only the desktop calls it |

It emits `Changed(id, machine)`, `Removed(id)` and `ThumbnailChanged(id)`.

## Machines

Each machine is a folder in `~/.local/share/luft-machines/machines` with its settings in `machine.toml`, its drive as a qcow2 overlay, its firmware variables and its snapshots. Copies, forks and snapshots clone files with reflinks, so they take no time or room until they change, which needs a Btrfs or XFS home.

QEMU runs with KVM, the host's processor, virtio devices, memory from a memfd, drives through io_uring on an iothread and sound through PipeWire. Its screen goes over QEMU's D-Bus display with the graphics card's buffers shared, never copied. A machine with accelerated graphics gets the computer's graphics card through Venus, which QEMU can't save while it runs, so those machines only start and stop. Windows machines get Hyper-V enlightenments, Secure Boot and a TPM from swtpm.

Each machine's processes run in their own `luft-machine-<id>.scope`, so a machine keeps running when the service quits or restarts, and the service takes it up again from its QMP socket in `$XDG_RUNTIME_DIR/luft-machines`. The QMP connection closing is how the service learns a machine stopped; nothing is polled.

## Sleep, snapshots and copies

Sleeping pauses the machine and saves its memory and devices to one file with QEMU's mapped-ram format over several channels, then stops it. Waking starts QEMU waiting for that file, loads it and carries on, in about a second. Snapshots of a running machine do the same without stopping it, and a fork of a running machine is a snapshot that becomes a sleeping machine of its own.

## Luft machines

A machine made from a Luft image doesn't install anything when it's made. The first machine of an image installs it once: a helper machine started from the image's own kernel runs the image's installer onto an empty drive, with an account whose password the machine shows. Later machines grow from that drive.

Then the service boots the installed system once with the machine's memory and processors, waits until the desktop is up and signed in, and saves it as it runs into a warm template. A machine made from a template maps the template's memory privately and only loads its devices, so it is at its desktop in a few seconds and shares every page it doesn't change. A machine stays on the template until its memory or processors change.

The guest agent, `luft-guest`, is in every Luft image and only starts inside a virtual machine. It listens on vsock port 7100 and runs commands, copies files and opens a virtio port once the desktop is up, which is how the service knows a machine is ready. The host proves itself with a token it gives the machine through QEMU's firmware configuration each time the machine starts or wakes.

## Agents

Anything that isn't Terrarium or the desktop counts as an agent, and apps in a sandbox can't reach the service at all. A machine an agent makes is that agent's: it may drive, change and delete it without asking. Stopping, deleting, changing, restoring, running commands in or seeing the screen of one of your machines needs you to approve it. luft asks the desktop, which shows what the agent asked for and, once you approve, calls `Grant` for exactly that one call from that program, valid for two minutes.
