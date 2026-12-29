---
title: When Luft can't start
description: The screen that replaces systemd's emergency prompt, who may open a shell, Rescue, and the watchdog for hung graphics.
sidebar:
  order: 8.5
---

Luft never leaves anyone at systemd's emergency prompt. What people see and choose is in [Recovery and troubleshooting](/system/recovery/#luft-couldnt-start).

## The screen

Whenever the startup image or the installed system would go to `emergency.target` or `rescue.target`, Sushi shows a screen saying Luft couldn't start, with the reason when it can tell: the system disk is missing or couldn't be opened, a system file is damaged, an update didn't finish starting, or a drive couldn't be unlocked or mounted. The targets stay as they are, so everything that isolates to them still does. Only `emergency.service`, `rescue.service` and dracut's `dracut-emergency.service` run `sushictl failure` in place of `sulogin`. Without a display the same choices are listed on the console, picked by number. Nothing on the screen times out.

Start the previous version works through SushiBoot. SushiBoot names the version before the one it started in the `LuftBootPrevious` variable, and the screen asks for it by writing the started entry to `LuftBootGoBack`, which SushiBoot clears when it reads it. The next start then goes back the same way as after [an update that doesn't start](/inside/system/boot/#when-an-update-doesnt-start).

A system file that doesn't match the version that started is never read. The startup image refuses a system whose digest isn't the one on the signed command line, and the kernel refuses any file whose fs-verity digest isn't the one the image records. If it refused one before the login screen, `sushi-integrity.service` stops there with the same screen.

## Opening a shell

A shell can change Luft's own partition, which isn't encrypted, but it can't open what is. Until someone signs in, everyone's homes and the computer's private files are [locked](/inside/security/encrypting/#account-volumes), so what a shell must never get at is a key that's already in memory, or one the TPM would still give out.

- In the startup image, the shell opens without asking. If something encrypted is open, as after a [trusted startup](/inside/security/encryption/), Sushi closes it first: it unmounts the volume, removes its mapping, which makes the kernel drop the key, and deletes the credentials trustd keeps in memory, such as those it took from the TPM for [fingerprints at startup](/inside/security/encrypting/#requiring-trusted-startup).
- On a running system where nobody has signed in since it started, Sushi does the same before the shell opens. Trusted startup has opened the machine volume by then, and anyone with a USB stick can change the system partition so that Luft stops at this screen. On a [kiosk](/organizations/kiosks/), whose storage opens without anyone signing in, the journal goes back to memory and swapping to files stops first.
- On a running system after someone signed in, what they unlocked is still open to the shell, and the machine volume stays open after they sign out too. The credentials trustd keeps in memory are deleted here as well, since they reach further: other people's homes with their fingerprints, and the machine volume after a restart.
- When root has a password, `sulogin` asks for it on a running system. It only counts as proof after someone signed in, because until then `/etc/shadow` is what the system partition says. Before that, everything is locked first anyway.
- When Luft can't tell which disk it started from, no shell opens, unless root's password protects it after someone signed in.

Whether someone signed in comes from `/run/trustd/signed-in`, which trustd writes once a home has opened with a password, key, card or fingerprint. `/run` is in memory and starts empty, and only root can write there, so nothing on the drive can put the file in place.

A shell opened before anyone signed in can't get the volume back. After it closes, Restart starts over with trusted startup as usual. If you continue starting Luft from the shell instead, signing in asks for a recovery key.

A disk that was unlocked can be pulled out afterwards while the kernel goes on holding its key, which a copy of the disk shares. So before a shell on a running system, Sushi looks through the unlocked disks and replaces the mapping of each one whose partition is gone with one that fails (`dmsetup wipe_table`), which makes the kernel drop the key. A shell in the startup image, or before anyone signed in, starts with root's kernel keyring emptied. If any of this fails, for example because something still uses the volume, no shell opens and the screen stays.

Before every shell except one that root's password protects after someone signed in, Sushi extends PCR 11 and PCR 15. Trusted startup's token is bound to PCR 11 and Luft Keyring to PCR 15, so until the next restart neither opens by itself, signing in may ask for a recovery key, and the shell says so when it opens. When the TPM doesn't take the change, no shell opens.

## Rescue

Every startup image has a Rescue profile, listed under the newest version in the menu. It starts `rescue.target` with messages on screen and the splash off, then shows the same screen titled Luft is in Rescue, where Open a shell needs nothing more, unless root has a password.

The shell reaches the system partition and the startup files, which aren't encrypted. Nobody signs in there, so the machine volume and everyone's homes stay locked, and the TPM doesn't open them either: only the main profile carries a signed TPM policy.

`luft-rescue-seal.service` extends PCR 15 as Rescue starts, before anything can open a shell, so nothing Luft Keyring or another program sealed to this installation opens there. If the TPM doesn't take the change, Rescue restarts the computer. A TPM the firmware announces but that never shows up as a device can't unseal anything either, so Rescue starts without this step.

Without the splash, `sushictl ask-on-console` answers password requests for drives on the console in place of `systemd-tty-ask-password-agent`, through a drop-in for `systemd-ask-password-console.service`. It names the console's keymap from `/etc/vconsole.conf`, reads a drive's recovery key with any spacing, case and four-letter word starts, and tries a word that isn't on the list again with Y and Z swapped. No word turns into another that way, and the checksum stops a mistyped key before systemd-cryptsetup tries it. Anything that isn't 12 words goes to the drive as typed.

## Hung graphics

`luft-settings` asks Kestrel every 30 seconds whether its frames still reach the screen. It asks every 3 seconds while Kestrel waits on the CPU or memory, after the power or sleep button is pressed, after waking from sleep, or once frames start to wait. To notice those buttons while Kestrel is stuck, the session may read the power and sleep button devices, and nothing else of the keyboard.

When Kestrel stops answering for 6 seconds, the power button turns the computer off directly until it answers again. After 15 seconds, `luft-watchdog` is told. It restarts the computer cleanly only once the kernel confirms a GPU failure, never while Kestrel is merely short of memory, and saves a report to `/var/lib/luft-watchdog/incidents`, readable only by administrators. At the next start Sushi explains what happened, and Settings lists the last ten incidents under System, Recent problems.
