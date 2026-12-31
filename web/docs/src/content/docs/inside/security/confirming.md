---
title: Confirming it's you
description: When Luft asks the person at the screen instead of trusting the program that asked, and what those prompts can and can't stop.
sidebar:
  order: 3.5
---

Some actions are sensitive whichever of your programs asks, because they would show your secrets, reach into a sandboxed app's data, or weaken a protection. Since every program outside a sandbox is [you](/inside/security/identity/), Luft can't trust the caller for these. It asks the person at the screen: Roof shows a prompt, and `luft-authenticate` checks the fingerprint or password against the computer's sign-in rules.

These prompts can't stop malware that already runs as you, which could act on the screen as you do. They stop programs from doing these things quietly, and stop someone at your unlocked computer from opening your passwords.

## How a prompt behaves

Every system prompt, from the firewall's question and polkit's prompt to the portal's requests, stays until it's answered. Clicking elsewhere and typing don't close it. Escape turns the request down, and so does Enter, unless the prompt is there to type or choose something, like a password or the app to open a file with. For 0.75 seconds after it appears Enter, Escape and its buttons do nothing, so a key or click meant for something else can't answer it.

No prompt shows over the lock screen. Every dialog goes through one gate in Kestrel: while the screen is locked a prompt waits off screen, where it can't take the keyboard, and shows after the unlock. Keyring prompts and the confirmation to restart or log out, are refused instead and asked again later. The one prompt the lock screen lets through is the confirmation for its own power menu.

A Kestrel that starts again after a crash holds all input until it knows whether the screen was locked and has put the lock screen back, so nothing typed in between reaches the desktop behind it.

When a change needs an administrator, the prompt offers the ways the lock screen does and leads with the best one enrolled: a security key, a smart card, the fingerprint, then the password, unless the organization leaves it out ([how](/inside/security/sign-in/#administrator-prompts-and-sudo)). For a key, type its PIN, then touch it when the prompt asks. With the fingerprint, touch the reader, or choose **Use password instead**, or just start typing, which switches to the password and keeps what you typed. **Use fingerprint** goes back while the reader still listens. After three fingers it doesn't recognize, or when the reader goes away, the prompt asks for the password and says why, with **Try fingerprint again** beside it. When several administrators could allow the change and you aren't one, pick whose key, card, finger or password confirms it.

Prompts name an app only by what can be checked: a sandboxed app by its sandbox's app ID, a program outside a sandbox by the program it runs or the app whose launcher starts it. A name or window class the app chose never shows. When nothing can be checked, the prompt says "An app" with the window's title in quotes.

## Signing in and unlocking

At the login screen, greetd's PAM rules start with `pam_luft_authenticate.so`, which asks the login screen how this person signs in. For a fingerprint it runs the system's `fingerprint-auth` rules in `luft-authenticate --fingerprint`, and typing a password stops the reader at once. For a security key or smart card, `pam_luft_sign_in.so` asks `luft-sign-in` ([Security keys and smart cards](/inside/security/sign-in/)). Otherwise, or once the reader gives up, `password-auth` asks for the password, unless the organization leaves it out. Exactly one decides, followed by the usual account, keyring and session rules. On the lock screen too, results from fprintd only change what the prompt shows; only the PAM rules let anyone in.

## What asks

- Managing Luft Keyring in Settings: the access history, apps' own secrets, removing SSH keys, changing the PIN. Once confirmed, Settings can keep managing for five minutes.
- A sandboxed app using an item another app saved. Until it's allowed, listing and searching leave out everything the app wasn't given, so it can't learn what else is saved or probe for values. The only way to an item it doesn't have is to name it with exactly the attributes it was saved with; it then shows as locked, and unlocking it asks you. That's how an app finds what it saved before it was sandboxed.
- A sandboxed app signing with one of your SSH keys, every key included, not only those added with `ssh-add -c`.
- A program of yours touching a window you opened through Tandem, Luft's tool for seeing and using windows. Sandboxed apps can't reach Tandem at all. The answer lasts for one request or until the program quits.
- An app taking over the keyboard shortcuts, except Luft's own apps, recognized by a Wayland window from a program under `/usr/lib/luft/apps` or `/usr/lib/sabine/com.lantharos.*`. X11 windows all arrive through Xwayland's one connection and can name themselves anything, so they're asked every time.
- An app getting keyboard shortcuts that reach it while you use other apps, through the desktop portal. Each new shortcut is listed with its keys, and the app gets none of them if you don't allow it.
- Sharing the screen, controlling the computer and capturing input, through the desktop portal, each time unless **Remember my choice** was ticked. For control and input nothing is ticked in advance and Enter picks Cancel. Roof's guard keeps one list of who sees the screen or sends input now and who may again; the token the portal hands back works only while its entry is there. [D-Bus interfaces](/build/dbus/#kestrel-and-roof) has the interface that lists and ends them.

Tandem's and the shortcuts prompt keep apps from acting unnoticed; they aren't a wall between your programs, which are all you.

What isn't sensitive never asks: using what you saved, adding keys, locking the keyring, or making anything stricter. `ssh-add -d` doesn't ask because it doesn't delete a stored key, only puts it away until the next sign-in; deleting is Settings' job.

## Notifications, recording and the lock screen

- A notification shows as coming from the process that sent it. Only the relay that owns `org.freedesktop.Notifications` can speak for another process. Programs without an app share at most 30 notification groups.
- The privacy indicator shows every program that records, once sound really reaches it, whatever it calls itself. Two are left out, both recognized by the process the sound server saw connect: dictation Roof started itself, and Settings' input level meter. Programs that use the PulseAudio protocol all arrive through `pipewire-pulse`, so nothing vouches for them: the indicator shows them under the name they gave, marked as not verified, and offers to mute them.
- Locking empties the clipboard and its history. The lock screen shows which apps have notifications, not what they say, unless that was turned on.

Two services act without asking because nothing could be gained from a prompt. trustd records that a version of Luft started once the login screen or desktop has been on screen a moment, which at worst keeps a broken update from rolling back by itself while the previous version stays in the boot menu. `luft-watchdog` restarts the computer only when the kernel shows the GPU failed or Kestrel's threads are stuck in the driver, and anyone at the screen could restart it anyway.

## Changes from the command line

`luft` changes what Settings can change, for you or for an agent you run; [the terminal](/system/terminal/) shows how to use it. It adds no power of its own. Settings your programs may change anyway, such as the style or the taskbar, it changes directly. Settings that belong to the whole computer and need an administrator in Settings change only after a review on the screen:

1. luft checks every value against what the setting takes, drops ones already set, and sends the whole set to Roof's review.
2. Roof answers only `/usr/bin/luft` from the image, judged through its pidfd like any prompt. It refuses while the screen is locked, while another review is open, and after five in a minute.
3. Roof reads the current values itself, system ones through `com.lantharos.Changes1.Read`, and lists every change from what it is to what it becomes, with the warning Settings shows and the program that ran luft. **Don't change** is what Enter picks. If luft goes away, the window closes.
4. On **Change**, Roof makes exactly what it showed. System settings go to the `changes` service, which answers only Roof’s guard in `kestrel.service`, asks polkit to confirm it's an administrator once for the set, every time, and makes each change through the service that owns it.

A program that traces luft or feeds it arguments can only change what the window lists, and a person still has to approve it. `changes` runs as root with only `CAP_SYS_PTRACE`, which it needs to read its caller's program through the pidfd, and stops after half a minute without calls.

What needs the warnings and steps of Settings stays there: online accounts, remote login, encryption, Luft Keyring, the firewall and running an unreviewed extension inside the desktop. luft names the Settings page instead.

Every set luft makes is kept in `~/.local/state/luft/history.json`, the newest hundred, with how to put each setting back. `luft undo` puts back the newest set, and a set with system settings goes through a new review. `luft mcp` serves the same commands over the Model Context Protocol; its `propose_changes` tool takes the whole set as one object, since the person reviews it as one.

Virtual machines use the same review for one thing at a time. When an agent asks to stop, delete, change, restore, copy or see one of your machines, or to run a command, read or write a file or open an app in it, luft calls `ReviewMachine` on Roof's review with the machine, the action and the command, path or app. Roof names the machine itself, shows which account a command runs as, its folder and its environment, and, on **Allow**, tells the machines service to take that one call from that luft; [Virtual machines](/inside/system/machines/#agents) has the rest.

Tandem pauses access while a system prompt is open. Review the request yourself before approving it.
