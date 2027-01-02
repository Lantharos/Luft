---
title: Installing alongside Windows
description: Share a drive with Windows, and what Luft changes in Windows to make that smooth.
sidebar:
  order: 5
asks:
  - dual boot
  - dual boot windows
  - install next to windows
  - keep windows
  - choose windows at startup
  - { ask: bitlocker, to: when-windows-cant-be-made-smaller }
  - { ask: can't shrink windows, to: when-windows-cant-be-made-smaller }
  - { ask: fast startup, to: what-luft-changes-in-windows }
  - { ask: time wrong after switching from windows, to: what-luft-changes-in-windows }
  - { ask: clock wrong dual boot, to: what-luft-changes-in-windows }
  - { ask: bluetooth devices from windows, to: what-luft-changes-in-windows }
  - { ask: windows update fast startup, to: after-a-windows-update }
  - { ask: open windows files, to: opening-windows-files }
  - { ask: access c drive, to: opening-windows-files }
  - { ask: windows drive read only, to: opening-windows-files, shared: true }
---

Luft can share a drive with Windows. Install Luft makes Windows' partition smaller and puts Luft in the space it frees, and Luft's boot menu lets you choose which system to start each time the computer starts. When you don't choose, it starts the one you started last. Choosing Windows restarts the computer straight into Windows, so BitLocker unlocks Windows by itself rather than asking for its recovery key.

There are two ways to get there:

- From a [USB stick](/start/usb-stick/), choosing **Next to Windows**. Drag the edge between the two to decide how much each system gets; Windows keeps its files and at least 20 GB to grow.
- From Windows with [Meet Luft](/start/meet-luft/), which makes the room with Windows' own tools before restarting. This also works when Windows is locked with BitLocker.

## When Windows can't be made smaller

Install Luft won't touch Windows when changing it could lose data. It says why on the drive, and **What to do…** shows the steps:

| What you see | What to do |
| --- | --- |
| BitLocker keeps Windows' drive locked | Turn off device encryption in Windows, use [Meet Luft](/start/meet-luft/), or shrink Windows' drive in Disk Management and choose its **Free space** |
| Windows is only asleep, which is also how Fast Startup shuts it down | Start Windows, hold <kbd>Shift</kbd> while choosing **Shut down**, then start from the stick again |
| Windows has to check its drive | Restart Windows once |
| Windows fills its drive | Free up space in Windows |

## What Luft changes in Windows

Each has its own switch under **Windows options…**, also when Luft goes onto another drive than Windows:

- **Turn off Fast Startup in Windows.** With Fast Startup, *Shut down* in Windows is really a kind of hibernation. Windows' drive stays in use, and sound, Wi-Fi and Bluetooth can start in Luft in the state Windows left them. Luft changes the setting while Windows is fully off, and keeps a copy of Windows' registry as it was, at `Windows\System32\config\SYSTEM.luft-backup`.
- **Keep the clock right in both.** Windows keeps the computer's clock in local time and Luft in UTC, so the time jumps when you switch. Luft asks Windows to use UTC too. If the installer couldn't, because Windows wasn't fully shut down, Luft offers it once in a notification.
- **Bring your Bluetooth devices.** Devices paired in Windows work in Luft right away. Ones you pair in Windows later come over from Settings, under Bluetooth.

Windows' settings are only changed when Windows was shut down fully and isn't locked with BitLocker. To do it yourself in Windows instead: in Control Panel, open Power Options, *Choose what the power buttons do*, and clear *Turn on fast startup*. For the clock, run this in a terminal opened as administrator:

```powershell
reg add "HKLM\System\CurrentControlSet\Control\TimeZoneInformation" /v RealTimeIsUniversal /t REG_DWORD /d 1 /f
```

## After a Windows update

Windows updates sometimes turn Fast Startup back on. When Luft starts after Windows was hibernated or fast-started, it resets the sound chips before anything uses them and, once, explains Fast Startup in a notification that can turn it off when Windows is next fully shut down.

## Opening Windows' files

Windows' drive shows up in [Rover](/apps/rover/). While Windows is asleep it opens read-only, so nothing Windows still has open gets changed.

When you no longer need Windows, [remove it from Luft](/system/remove-other-systems/) and use its space for your files.
