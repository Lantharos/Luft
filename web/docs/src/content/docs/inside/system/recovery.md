---
title: When Luft can't start
description: The screen that replaces systemd's emergency prompt, signing in to Rescue, and the watchdog for hung graphics.
sidebar:
  order: 8.5
---

Luft never leaves anyone at systemd's emergency prompt. What people see and choose is in [Recovery and troubleshooting](/system/recovery/#luft-couldnt-start).

## The screen

Whenever the startup image or the installed system would go to `emergency.target` or `rescue.target`, Sushi shows a screen saying Luft couldn't start, with the reason when it can tell: the system disk is missing or couldn't be opened, a system file is damaged, an update didn't finish starting, or a drive couldn't be unlocked or mounted. The targets stay as they are, so everything that isolates to them still does. Only `emergency.service`, `rescue.service` and dracut's `dracut-emergency.service` run `sushictl failure` in place of `sulogin`. The screen never opens a shell, in the startup image or on a running system: whoever is at the computer hasn't shown who they are, and the machine volume may already be open. Without a display the same choices are listed on the console, picked by number. Nothing on the screen times out.

Start the previous version works through SushiBoot. SushiBoot names the version before the one it started in the `LuftBootPrevious` variable, and the screen asks for it by writing the started entry to `LuftBootGoBack`, which SushiBoot clears when it reads it. The next start then goes back the same way as after [an update that doesn't start](/inside/system/boot/#when-an-update-doesnt-start).

A system file that doesn't match the version that started is never read. The startup image refuses a system whose digest isn't the one on the signed command line, and the kernel refuses any file whose fs-verity digest isn't the one the image records. If it refused one before the login screen, `sushi-integrity.service` stops there with the same screen.

Start Rescue writes the Rescue entry of the version that started to `LoaderEntryOneShot`, the variable systemd-boot uses too, and restarts. It's left out when the boot menu lists no such entry, as on Luft's USB stick, and when Rescue itself is what couldn't start.

## Rescue

Every startup image has a Rescue profile, listed under the newest version in the menu. It starts `sushi-rescue.target` instead of the desktop, with messages on screen and the splash off: the basic system, logind, the firewall and the service that blocks [apps an organization doesn't allow](/organizations/policy/).

`sushi-rescue.service` runs greetd with `sushi-rescue` as its greeter, which draws on the splash, so it needs neither the desktop nor a graphics driver. It lists the people the login screen would, or goes straight to the password when there's only one. Signing in goes through the login screen's own PAM rules and trustd, so the same passwords, waiting times and policies count, and a home opens the same way. Without a display, the same questions are asked on the text console.

greetd then starts the person's shell on the console, as them. It has no more rights than their terminal has on the desktop, and `sudo` asks administrators for their password. When the shell ends, greetd starts the greeter again. It finds `/run/trustd/signed-in`, which trustd writes once a home has opened, and restarts the computer, so nothing that was unlocked stays open for the next person.

Only the main profile carries a signed TPM policy. With [trusted startup](/inside/security/encryption/) on, Rescue therefore asks for the person's recovery key before their password. `luft-rescue-seal.service` also extends PCR 15 as Rescue starts, before anyone can sign in, so nothing Luft Keyring or another program sealed to this installation opens there by itself. If the TPM doesn't take the change, Rescue restarts the computer. A TPM the firmware announces but that never shows up as a device can't unseal anything either, so Rescue starts without this step.

When signing in doesn't work either, for example because a file it needs is damaged, the previous version or [Luft's USB stick](/start/usb-stick/) is the way back.

Without the splash, `sushictl ask-on-console` answers password requests for drives on the console in place of `systemd-tty-ask-password-agent`, through a drop-in for `systemd-ask-password-console.service`. It names the console's keymap from `/etc/vconsole.conf`, reads a drive's recovery key with any spacing, case and four-letter word starts, and tries a word that isn't on the list again with Y and Z swapped. No word turns into another that way, and the checksum stops a mistyped key before systemd-cryptsetup tries it. Anything that isn't 12 words goes to the drive as typed.

## Hung graphics

`luft-settings` asks Kestrel every 30 seconds whether its frames still reach the screen. It asks every 3 seconds while Kestrel waits on the CPU or memory, after the power or sleep button is pressed, after waking from sleep, or once frames start to wait. To notice those buttons while Kestrel is stuck, the session may read the power and sleep button devices, and nothing else of the keyboard.

When Kestrel stops answering for 6 seconds, the power button turns the computer off directly until it answers again. After 15 seconds, `luft-watchdog` is told. It restarts the computer cleanly only once the kernel confirms a GPU failure, never while Kestrel is merely short of memory, and saves a report to `/var/lib/luft-watchdog/incidents`, readable only by administrators. At the next start Sushi explains what happened, and Settings lists the last ten incidents under System, Recent problems.
