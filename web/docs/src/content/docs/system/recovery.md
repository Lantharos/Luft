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
  - { ask: emergency shell, to: luft-couldnt-start }
  - { ask: damaged system, to: luft-couldnt-start }
  - { ask: safe mode, to: rescue }
  - { ask: recovery mode, to: rescue }
  - { ask: asks for recovery key, to: the-disk-asks-for-its-recovery-key }
  - { ask: enter recovery key, to: the-disk-asks-for-its-recovery-key }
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

When something stops Luft from starting, such as a disk that won't unlock or a damaged system file, a screen says **Luft couldn't start**, with the reason when Luft can tell, and offers:

- **Enter recovery key**, when the disk couldn't be unlocked
- **Restart**
- **Start the previous version**, when the computer has one. Luft goes back to it, and keeps it until the next update
- **Show details**, what didn't start and the errors behind it, handy when asking for help
- **Open a shell**, to fix things by hand. It asks for the disk's recovery key or passphrase first, or for root's password if you gave root one

Choose with the arrow keys and <kbd>Enter</kbd>. None of them change your files. [When Luft can't start](/inside/system/recovery/) explains why a shell asks first and what it locks afterwards.

## Rescue

**Rescue**, under the newest version in the boot menu, starts a minimal system with messages on screen. It asks for the disk's recovery key or passphrase, since the TPM never unlocks the disk in Rescue, then shows the same screen, where **Open a shell** opens a root shell right away.

The prompt shows the keyboard layout it uses. Type the 12 words in any case, with spaces between them; the first four letters of each are enough. Words typed with Y and Z swapped, as happens between German and English keyboards, still work, and a mistyped word is caught before the disk is tried.

## The disk asks for its recovery key

An encrypted disk normally unlocks by itself with the TPM. It asks for the recovery key when the way the computer starts has changed, such as Secure Boot being turned off, keys being added to or removed from the firmware, or another boot loader starting Luft, and once after an update that moved Luft to a newer key for unlocking. The prompt says why it's asking.

Type the 12 words of the recovery key you saved, in order. The first four letters of each word are enough: the rest fills in, and Space or Tab goes to the next word. If one of the words isn't right, it says so before trying. An older recovery key of 64 letters in groups of eight works too when you type it exactly as you saved it, dashes included, and Settings then offers to replace it with one of 12 words. Once the desktop is up, Settings, under Privacy and security, says the computer starts differently now when its Secure Boot keys changed. If you made the change, confirm it there with your password so the disk unlocks by itself next time. If you didn't, leave it: the disk keeps asking for the recovery key, and someone may have changed how your computer starts. With Secure Boot off, Settings offers to link the TPM again instead.

During the upgrade to encrypted homes, have this key at hand: see [Moving to encrypted homes](/system/updates/#moving-to-encrypted-homes).

## The screen stays dark from a USB stick

Hold <kbd>Esc</kbd> while the stick starts and choose **Luft with basic graphics**. It uses the firmware's screen, which is slower but enough to install. Installing picks the right graphics driver for the computer.

## The firmware forgot its settings

| What you see | What to do |
| --- | --- |
| The computer starts but the boot entry for Luft is gone | Nothing. The firmware's fallback starts Luft, and Luft puts its entry back |
| *Verification failed: (0x1A) Security Violation* | The firmware's keys were reset. On the blue screen, choose **Enroll key from disk**, then the EFI partition, `EFI`, `luft`, `luft.cer`, **Continue**, **Yes** and **Reboot**. The disk unlocks by itself again afterwards |

## The graphics stopped responding

When the graphics card hangs entirely, Luft restarts cleanly and explains what happened at the next start, with suggestions for the computer. Settings lists these under System, **Recent problems**. See [NVIDIA graphics](/system/nvidia/#when-the-graphics-driver-stops-responding) for a common cause on NVIDIA cards.

## When an app stops responding

[Barometer](/apps/barometer/) (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Esc</kbd>) ends or force quits it.
