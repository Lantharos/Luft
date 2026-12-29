---
title: Recovery and troubleshooting
description: The boot menu, going back to an earlier version, what Luft offers when it can't start, Rescue, and other problems.
sidebar:
  order: 7
asks:
  - won't boot
  - troubleshooting
  - { ask: boot menu not showing, to: the-boot-menu }
  - { ask: grub menu, to: the-boot-menu }
  - { ask: boot into windows, to: the-boot-menu }
  - { ask: bios settings, to: the-boot-menu }
  - { ask: update broke something, to: something-broke-after-an-update }
  - { ask: undo update, to: something-broke-after-an-update }
  - { ask: emergency shell, to: rescue }
  - { ask: damaged system, to: luft-couldnt-start }
  - { ask: safe mode, to: rescue }
  - { ask: recovery mode, to: rescue }
  - { ask: asks for recovery key, to: luft-asks-for-your-recovery-key }
  - { ask: enter recovery key, to: luft-asks-for-your-recovery-key }
  - { ask: couldn't verify startup, to: luft-asks-for-your-recovery-key }
  - { ask: black screen booting usb, to: the-screen-stays-dark-from-a-usb-stick, shared: true }
  - { ask: basic graphics mode, to: the-screen-stays-dark-from-a-usb-stick }
  - { ask: security violation, to: the-firmware-forgot-its-settings }
  - { ask: boot entry missing, to: the-firmware-forgot-its-settings }
  - { ask: graphics driver crashed, to: the-graphics-stopped-responding }
  - { ask: screen froze, to: the-graphics-stopped-responding }
---

## The boot menu

When Windows or another system is on the computer, Luft's boot menu shows itself for 10 seconds as the computer starts. Press any key to stop the countdown. When nobody picks, it starts the system you started last, so Windows can restart as often as an update needs. With only Luft on the computer, the menu stays hidden: hold any key while the computer starts to show it. It lists:

- the newest version of Luft, and below it **Rescue**
- **Previous versions**, to start the one before the last update
- Windows and other systems on the computer
- **Firmware settings**, when the firmware supports it

From a running Luft, holding <kbd>Alt</kbd> in the Restart dialog shows **Restart to startup options**, which restarts into the menu.

## Something broke after an update

- If the new version doesn't reach the login screen in three tries, Luft goes back to the version that last worked by itself, and says so before the login screen.
- If the desktop keeps stopping as soon as you sign in to a new version, Luft goes back to the version before and restarts, and says so before the login screen.
- If it starts but something's wrong, go back in Settings, under System, **Update settings**, **Go back to the previous version**, or pick the previous version in the boot menu.

Your files and settings stay as they are either way. See [How updates work](/system/updates/#going-back).

## Luft couldn't start

When something stops Luft from starting, such as a drive that's missing or a damaged system file, a screen says **Luft couldn't start**, with the reason when Luft can tell, and offers:

- **Restart**
- **Start the previous version**, when the computer has one. Luft goes back to it, and keeps it until the next update
- **Show details**, what didn't start and the errors behind it, handy when asking for help
- **Start Rescue**, to sign in and fix things by hand

Choose with the arrow keys and <kbd>Enter</kbd>. None of them change your files. [When Luft can't start](/inside/system/recovery/) explains how the screen works.

## Rescue

**Rescue** starts a minimal system without the desktop, for repairing Luft by hand. Choose it under the newest version in the boot menu, or **Start Rescue** when Luft couldn't start.

Choose who you are and type your password, as on the login screen. With [trusted startup](/system/security/#trusted-startup) on, it asks for your recovery key first. A terminal then opens with your own files. Administrators can change the system there with `sudo`. Type `exit` when you're done, and the computer restarts.

If you can't sign in there either, start the previous version, or start the computer from [Luft's USB stick](/start/usb-stick/).

## Luft asks for your recovery key

With [trusted startup](/system/security/#trusted-startup) on, signing in normally takes only your password. When Luft couldn't verify how the computer started, it asks for your recovery key first, then your password. That happens when:

- Secure Boot is off, or keys were added to or removed from the firmware
- something other than Luft's own boot menu started Luft, or files were added next to its startup image
- the computer started **Luft without its key**, because it doesn't [trust Luft's key](/start/first-start/#the-blue-screen)
- the TPM was cleared or replaced

Type the 12 words you saved, in order. The first four letters of each are enough, and Space goes to the next word. Everyone uses their own words, and Luft asks again at the next start for as long as the computer starts this way.

Once you're in, undo the change if you can, such as turning Secure Boot on again. If you want to keep it, such as new Secure Boot keys or a new TPM, an administrator chooses **Trust this startup** in Settings, under Privacy and security, **Device encryption**, and enters their recovery key. From the next start a password is enough again. If you don't know what changed, leave it: someone may have changed how your computer starts.

Without trusted startup, signing in only takes your password, and the key is there in case you forget it.

## The screen stays dark from a USB stick

Hold <kbd>Esc</kbd> while the stick starts and choose **Luft with basic graphics**. It uses the firmware's screen, which is slower but enough to install. Installing picks the right graphics driver for the computer.

## The firmware forgot its settings

| What you see | What to do |
| --- | --- |
| The computer starts but the boot entry for Luft is gone | Nothing. The firmware's fallback starts Luft, and Luft puts its entry back |
| *Verification failed: (0x1A) Security Violation* | The firmware's keys were reset. On the blue screen, choose **Enroll key from disk**, then the EFI partition, `EFI`, `luft`, `luft.cer`, **Continue**, **Yes** and **Reboot** |

## The graphics stopped responding

When the graphics card hangs entirely, Luft restarts cleanly and explains what happened at the next start, with suggestions for the computer. Settings lists these under System, **Recent problems**. See [NVIDIA graphics](/system/nvidia/#when-the-graphics-driver-stops-responding) for a common cause on NVIDIA cards.

## When an app stops responding

[Barometer](/apps/barometer/) (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Esc</kbd>) ends or force quits it.
