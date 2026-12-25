---
title: Kestrel's prompts
description: The D-Bus interfaces through which Luft Keyring, GnuPG, the luft command and Schelf ask through Kestrel's own dialogs.
sidebar:
  order: 6.5
---

Luft Keyring, GnuPG's pinentry, the `luft` command and Schelf's app sandboxes never draw their own dialogs. They ask Kestrel, whose prompts never show on the lock screen. Each interface answers exactly one program, judged by the executable it runs rather than its bus name, since whoever calls chooses the dialog's words and gets what's typed. Secrets never cross the bus: they travel through file descriptors. [Who an app is](/inside/security/identity/) explains how Kestrel tells these programs apart from everything else running as you.

## Keyring prompter

`com.lantharos.Roof.KeyringPrompter` at `/com/lantharos/Roof/KeyringPrompter` answers only `luft-keyring`: the owner of `org.freedesktop.secrets`, running `/usr/libexec/luft-keyring` with the group that program is installed setgid to. A debug build of Roof only checks the bus name, so the keyring checks can stand in for the keyring.

| Method | Arguments | Returns | Asks |
| --- | --- | --- | --- |
| `Access` | `s` handle, `a{sv}` request | `u` response, `a{sv}` results | Whether an app may use something |
| `Password` | `s` handle, `a{sv}` request, `h` secret | `u` response | A password or PIN, written to the pipe `secret` |
| `Close` | `s` handle | | Closes that prompt |

| Key | Type | For | Means |
| --- | --- | --- | --- |
| `title`, `body` | `s` | both | Text |
| `app`, `icon` | `s` | both | The desktop ID whose icon is shown, or a symbolic icon when there's no app |
| `fingerprint` | `b` | both | A fingerprint decides (`Access`), or is offered beside the password (`Password`) |
| `allow`, `deny` | `s` | `Access` | Button labels |
| `remember` | `b` | `Access` | Offers Remember for this app; the answer comes back in the results |
| `label`, `continue` | `s` | `Password` | The field's name and the button's label |
| `warning` | `s` | `Password` | Shown above the field, such as after a wrong password |
| `numeric`, `confirm` | `b` | `Password` | A PIN, and a second field that must match |

The response is 0 when allowed or entered, 1 when declined, and 2 when closed by `Close`, the screen locking, or a newer prompt with the same handle. After `Password` returns, the dialog stays open until `Close`, and calling `Password` again with the same handle and a `warning` asks again in the same dialog. Prompts wait while the screen is locked, and handles are separate per caller. A caller that leaves the bus takes its prompts with it, both the one on screen and those still waiting.

## Pinentry

`com.lantharos.Roof.Pinentry` at `/com/lantharos/Roof/Pinentry` answers only `/usr/libexec/luft-pinentry` running outside a sandbox. GnuPG uses it for passphrases and smart card PINs; outside Roof, `luft-pinentry` hands over to the system's `pinentry`.

| Method | Arguments | Returns |
| --- | --- | --- |
| `Password` | `s` handle, `a{sv}` request, `h` channel | `u` response, `a{sv}` results with `remember` |
| `Confirm` | `s` handle, `a{sv}` request | `u` response |
| `Close` | `s` handle | |

Password requests can carry `cancel`, `mismatch` for when two entries differ, `remember` to offer saving the passphrase in the keyring under the `org.gnupg.Passphrase` schema, and `quality` to show GnuPG's rating while typing. Confirmations can carry `alternative`, a third button answered with 3, and `single`, for a message with one button. The channel is a socket: Kestrel writes `Q<length>` and the passphrase so far when it needs a rating and reads the rating back as a line, then writes `P<length>` and the passphrase once entered.

## Reviewing changes

Roof’s guard serves `com.lantharos.Roof.Changes1` on `com.lantharos.Roof` at `/com/lantharos/Roof/Changes`. The dialog shows a set of settings the [`luft` command](/system/terminal/) wants to change, and asks for approval.

```
Review(a(sv) changes) → (b approved, aa{sv} restore, s requester, s error)
ReviewMachine(s id, s action, s detail) → b approved
```

It answers only `/usr/bin/luft` from the system image, and refuses with `NotLuft`, `Locked`, `Busy` (another review is open) or `TooMany` (more than five a minute). Roof checks every value again against the settings catalogue and reads every current value itself. On approval it makes the system settings in one call to `com.lantharos.Changes1.Apply` on the system bus, which answers only Roof’s guard and asks polkit for an administrator's password, then applies personal settings. For a virtual machine, Roof looks up its name and grants the calling connection one use of the approved action with the same `detail`: the path for `read` and `write`, the app for `open`, and for `run` the command as JSON with its arguments, account, folder and environment. `restore` holds what undo puts back. [Who an app is](/inside/security/identity/) explains why a review is shaped this way.

## Administrator permission

Kestrel is the polkit agent. Every request runs the `polkit-1` PAM rules through polkit's own helper, which reports a success to polkitd itself; Kestrel only relays what the conversation asks and what the person types. With `with-fingerprint`, `pam_fprintd` comes first and claims the reader, so a conversation that sends a message before its first question is reading a finger. **Use password instead** starts a second conversation for the same request: its `pam_fprintd` finds the reader taken and hands over to `pam_unix`, which asks for the password while the first conversation keeps listening. Whichever succeeds first completes the request and Kestrel cancels the other. fprintd's `VerifyStatus` results only change what the glyph shows. The typed password lives in the field until it's sent and is never kept afterwards.

The prompt names the app from `polkit.subject-pid` the way every prompt does, and falls back to the action's icon. When the identities polkit offers don't include the person signed in, the prompt lists the administrators, leaving out root unless it's the only one, and asks the first.

## Drives

`com.lantharos.Roof.DriveAccess` at `/com/lantharos/Roof/DriveAccess` asks whether a sandboxed app may use a drive it looked for, as [App permissions](/build/sandbox/app-permissions/#drives-and-folders) describes:

```
Ask(h app, s drive) → (b allowed)
```

`app` is a pidfd of a process in the app's sandbox and `drive` a filesystem UUID. Kestrel judges the app by the sandbox that process is in, while the pidfd holds it, and looks the drive up in UDisks itself, so the asker picks neither the name nor the drive's label and size the prompt shows. It answers only Schelf from the system image running outside a sandbox: `schelf --sandbox` for AppImages and `schelf --watch-drives` for Flatpak apps.

| Error | When |
| --- | --- |
| `NotSchelf` | Something other than Schelf asked |
| `NotSandboxed` | The process isn't in a sandbox |
| `NotInFront` | None of the app's windows is in front, or was in the last ten seconds |
| `Locked` | The screen is locked, or the prompt couldn't be shown |
| `Busy` | Another drive is being asked about |
| `TooMany` | The app was asked about three times in the last minute |
| `Unknown` | No mounted filesystem, or more than one, has that UUID |
| `Closed` | The asker left before an answer |

**Don't allow** is what Enter picks. The answer only says what the person chose; the asker keeps it in the permission store.

On the Vulkan compositor Roof's guard serves the same method and errors as `com.lantharos.Roof.DriveAccess` at `/com/lantharos/Roof/DriveAccess`.
