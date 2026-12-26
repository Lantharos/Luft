---
title: D-Bus interfaces
description: How Luft's services name their errors, and the interfaces Kestrel, Post, the keyring, the password service and sign-in offer to apps.
---

Luft's services talk to apps over D-Bus, each under a `com.lantharos` name, and the checks hold every copy of an interface to one [source of truth](/inside/testing-vms/#d-bus-interfaces). The interfaces only Luft's own helpers may call are in [Roof's prompts](/inside/desktop/prompts/).

In a Luft app, use `luft_app::dbus::session().await?` for the session bus. Sabine gives a sandboxed app a filtered connection. Declare the services and object paths the app needs in `sandbox.talk` in `App.toml`.

## Errors

A failed call says what went wrong in a way apps can show in the person's language.

- An error is named `<interface>.Error.<Kind>`, such as `com.lantharos.Accounts1.Error.Unsynced`. Apps decide what to show by the kind, so a kind doesn't change once shipped.
- `NotAuthorized`, when polkit said no, and `Failed`, for anything without a kind of its own, exist on every service. A service adds a kind whenever an app needs to tell that failure apart: to translate it, to offer a way out, or to ask the person something. `NotInstalled` carries the missing model's id, so the app can offer the download.
- The message is one plain sentence the service wrote itself, which an app shows when it has no text of its own for the kind. It's in English, except from services with Fluent files of their own, such as the accounts service, which say it in the person's language. It never carries what a tool printed, a system error or a path the person didn't name; those go to the journal.

In a service, `luft_dbus::errors!` declares the kinds:

```rust
luft_dbus::errors!("com.lantharos.Windows1.Error" {
    DriveOpen,
    NotShutDown,
});
```

Code that returns `anyhow::Result` names a failure by returning the error itself, `Err(Error::DriveOpen("…".to_owned()).into())`, and it keeps its kind on the way out. Any other error becomes `Failed`, with the words of its outermost `context`, `bail!` or `anyhow!` when the service wrote those, and "Something went wrong. Try again." when it's a raw error from a tool or the system. So put what the person should read in `.context("…")` and leave the cause underneath. `luft_dbus::polkit::authorize` answers `NotAuthorized` by itself.

In an app, `luft_dbus::error::kind(&error)` gives the kind of a failed call and `luft_dbus::explain(&error)` its message. Map the kinds the page cares about to translated strings, and fall back to the message for the rest.

## Kestrel and Roof

On the session bus, `OpenWindows` uses `com.lantharos.Kestrel`. `Share`, `Sounds`, `Pens` and [`Appearance`](/build/colours-and-motion/#reading-the-palette) each use their full interface name. The other interfaces use `com.lantharos.Roof`. Sandboxed apps can read the palette, play a sound, request window capture and call the Send sheet.

| Interface and path | Does |
| --- | --- |
| `com.lantharos.Kestrel.OpenWindows`, `/com/lantharos/Kestrel/OpenWindows` | `List` returns each app's desktop file ID with its windows, each as the process ID, title and whether it answers Kestrel's checks; `Changed` follows. Barometer uses it to group apps by window and mark the ones not responding |
| `com.lantharos.Roof.Share`, `/com/lantharos/Roof/Share` | `Send(a(sh) files)` opens the Send sheet for files handed over as names and open file descriptors, where people pick a device nearby or an app. Only the app whose window is in front may call it, sandboxed or not, and at most five sheets a minute |
| `com.lantharos.Roof.Sounds`, `/com/lantharos/Roof/Sounds` | `Play(s name)` plays a sound of the theme, following the sound switches, at most four a second per caller apart from the on-screen keyboard's keys; sandboxed apps may call it. While the screen is locked, only `dialog-error` from outside a sandbox is heard. `Preview` plays regardless of the switches and `Check` says whether a file can be a custom sound, both for Settings |
| `com.lantharos.Roof.Activation`, `/com/lantharos/Roof/Activation` | `Token(u pid) → s` lets a file chooser bring its window forward when the requesting app has focus |
| `com.lantharos.Roof.DriveAccess`, `/com/lantharos/Roof/DriveAccess` | `Ask(h app, s drive) → b` asks whether a sandboxed app may use a drive. Only Schelf may call it; [Roof's prompts](/inside/desktop/prompts/#drives) has the rules |
| `com.lantharos.Roof.WindowCapture`, `/com/lantharos/Roof/WindowCapture` | `RequestAccess()` asks the person once whether the calling app may record windows and show notes over games, and returns once it may, or fails with `com.lantharos.Roof.WindowCapture.Error.Denied`. Sandboxed apps may call it; [Recording windows](/inside/desktop/kestrel/#recording-windows) has the rest |
| `com.lantharos.Roof.Sharing`, `/com/lantharos/Roof/Sharing` | `List` returns who sees the screen or sends input now and who may again, `Revoke(s id)` ends one, and `Changed` follows. Settings uses it under Privacy and security; sandboxed apps can't call it |
| `com.lantharos.Roof.Displays`, `/com/lantharos/Roof/Displays` | `State()` returns the layout serial, whether the panel rotates automatically, and the connected displays with their modes and direct input. Read it again on `Changed`. `Apply` takes that serial and the enabled groups, primary first. A group shares position, scale and rotation and lists each connector with its mode ID. Sandboxed apps cannot change the layout |
| `com.lantharos.Roof.Brightness`, `/com/lantharos/Roof/Brightness` | `Levels` reports brightness by connector and lists displays that stopped responding or lack brightness control. `SetLevel(s connector, d level)` sets a level from 0 to 1. Sandboxed apps cannot set brightness |
| `com.lantharos.Roof.Pens`, `/com/lantharos/Roof/Pens` | The `Devices` property lists the seat's pens and drawing tablets, each with the `VVVV:PPPP` ID GNOME's tablet settings use, its name, and whether it's a pen on a screen or a separate tablet |

`luft_app::share::send` calls `Share` for a Luft app, handing over the files it holds, so it works from a sandbox.

## Post

`luft-post` speaks LocalSend's protocol for [Post](/desktop/post/). D-Bus starts it as `com.lantharos.Luft.Post` the first time Roof calls it. `/com/lantharos/Luft/Post` has the devices nearby, whether it's looking, its name and the folder files go to as properties, and methods to send files or text, answer offers and PINs, cancel, and pair. Roof calls `Scan` while the Send sheet is open. It calls `Configure` with what people chose in `com.lantharos.luft.post` whenever that changes and whenever `luft-post` starts again, and Settings calls `StartPairing` and `StopPairing`. The rest of `luft-post` knows nothing of LocalSend, whose parts live in `src/localsend`, so another protocol could sit beside it. [Network](/inside/security/network/) covers who it answers.

## Printing

`luft-settings` serves `com.lantharos.Settings.Printing` at `/com/lantharos/Settings/Printing` on `com.lantharos.Settings`, talking to CUPS over its socket with Luft's own IPP client in `packages/system/cups`. It subscribes to CUPS's notifications and sends `Changed` when printers or jobs change, including each page a printer reports. `Jobs` returns the jobs not yet done, with the pages printed and the total when CUPS knows it, from `job-impressions` or else `job-media-sheets`. CUPS only has a total its client gave it, so jobs sent through Settings and the print portal carry `job-impressions`: the pages of a PDF in the chosen ranges, or one for a picture, times the copies, halved when a `page-set` of `odd` or `even` prints one side of the sheets. The print portal prints two-sided by hand as two such jobs for each copy, asking the person to turn the pages over in between, from its own copy of the document so it can read it again. `Status(s printer)` returns a printer's name for people, its `printer-state-reasons` and its supplies as `(name, level, colors)`, where `colors` holds one `#rrggbb` per colour of a cartridge and a level of -2 means unknown and -3 some left. `JobFinished(u job, s printer, s name, u state)` follows each of the caller's jobs that completed, was canceled or aborted. Kestrel's printing panel uses these, and Settings and the print portal use the rest.

## Keyring

`com.lantharos.Keyring1.AppSecrets` at `/com/lantharos/Keyring1` keeps tokens of an app's own, without prompts. Secrets travel through file descriptors, never in the message.

| Method | Does |
| --- | --- |
| `Store(s app, s name, h secret)` | Keeps up to 1 MiB read from the file descriptor |
| `Load(s app, s name, h output) → b` | Writes the secret to the file descriptor; false when there is none |
| `Delete(s app, s name) → b` | Removes it |
| `List(s app) → as` | The names the app has kept |

`app` is the caller's app ID. A sandboxed app can only name its own, so no other sandboxed app reads its secrets. Programs outside a sandbox all run as you, so naming an ID keeps their secrets apart without keeping them from each other ([Who an app is](/inside/security/identity/)). Luft apps use it through `luft_app::secrets`:

```rust
use luft_app::secrets;

secrets::store(APP_ID, "account-token", token.as_bytes()).await?;
let token: Option<Vec<u8>> = secrets::load(APP_ID, "account-token").await?;
secrets::delete(APP_ID, "account-token").await?;
```

A new kind of data for the keyring gets its own place in the vault's `Contents`, and its own module and interface in the daemon next to `ssh` and `manage`.

## Changing a password

`com.lantharos.Password1` at `/com/lantharos/Password1` on the system bus changes the caller's own password, for people in an active session at the computer: `ChangePassword(h current, h new)`, both through file descriptors. It checks the new password against the system's rules, then runs the `luft-password` PAM rules, which need the current password and lock Luft Keyring with the new one in the same step. It answers `WrongPassword`, `Wait` with the seconds until the next try as its message after too many wrong ones, `TooWeak` with the broken rule as its message (`too-short`, `too-similar`, `dictionary-word`, `contains-name`, `too-simple` or `rejected`), or `Failed`.

It runs as `luft-password.service`, which D-Bus starts for the call and which quits half a minute later, so the login screen's own settings service has no way to write `/etc`.

## Signing in

`com.lantharos.SignIn1` at `/com/lantharos/SignIn1` on the system bus is `luft-sign-in`, which keeps security keys and smart cards ([Security keys and smart cards](/inside/security/sign-in/)). `Ways(u uid)` lists how an account signs in, best first, for anyone. `Present` lists the accounts whose enrolled key or card is plugged in or in a reader now, only for root. The rest is about the caller's own account: `Methods` lists its keys as `(id, name, lock_on_removal)` and cards as `(id, name)`, whether it signs in with its password and whether it could turn that off; `FindSecurityKey`, `AddSecurityKey(s pin)`, `RemoveSecurityKey(s id)`, `SetLockOnRemoval(s id, b lock)`, `FindSmartCard`, `AddSmartCard(s pin)`, `RemoveSmartCard(s id)` and `SetPasswordSignIn(b allowed)` change them. `TouchSecurityKey(u step)` says when adding waits for a touch, and `Changed(u uid)` follows every change. Errors are `NotAuthorized`, `NoKey`, `NoCard`, `WrongPin`, `Blocked`, `PinTooSimple`, `TimedOut`, `AlreadyEnrolled`, `NothingElse` and `Failed`.
