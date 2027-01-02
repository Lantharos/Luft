---
title: App permissions
description: What an app declares, how Schelf decides what it gets, where permissions are kept, and how the store's catalog is trusted.
sidebar:
  order: 4.5
---

A sandbox is only as tight as what the app was given. Luft keeps every permission where no app can write it, gives an app only what a person agreed to, and installs only what schelf.store signed. The walls themselves are on [App sandbox](/build/sandbox/app-sandbox/).

## What an app declares

A [Sabine](https://github.com/Lantharos/Sabine) or [Adler](/build/adler/) app says what it needs in `App.toml`, in Flatpak's words:

```toml
[sandbox]
network = true
filesystems = ["xdg-documents", "xdg-download:ro"]
devices = ["usb"]
own = ["org.mpris.MediaPlayer2.notes"]
x11 = false
microphone = true
camera = false
power = false
```

| Key | Default | Means |
| --- | --- | --- |
| `network` | `true` | It can go online |
| `filesystems` | none | Folders besides Downloads: `home`, `xdg-desktop`, `xdg-documents`, `xdg-download`, `xdg-music`, `xdg-pictures`, `xdg-videos`, read-only with `:ro` |
| `devices` | none | `usb`, `serial` or `all`. The graphics card and playing sound need nothing |
| `microphone` | `false` | It records sound, from a microphone or from what the computer plays |
| `camera` | `false` | It uses cameras. An app that only uses the camera portal can leave this out and is asked the first time |
| `power` | `false` | It hears about sleep, the screen lock and the battery. What tells it also holds your user name and when you signed in, so it's shown before it installs. [App sandbox](/build/sandbox/app-sandbox/#sleep-lock-and-battery) lists what it can read |
| `windows` | none | `capture`: it records the windows it picks, such as a game, and shows notes over full-screen games. An app that leaves this out asks the first time, as [Recording windows](/inside/desktop/kestrel/#recording-windows) describes |
| `x11` | `false` | It draws through X11, which is shown before it installs |
| `own` | none | Session bus names it answers to, such as its media player. Names of the desktop's own services, and every media player at once, are refused |
| `pipewire` | `false` | It speaks to PipeWire itself. Every app in Schelf's sandbox reaches PipeWire, where Luft notices when it records; a Sabine app outside it needs this to |
| `talk` | none | Session bus names it calls besides the portals, notifications, the Secret Service, the tray and the palette, sounds, window recording requests and Send sheet. `name@/object/path` reaches only that object of the name |

The `talk` list can't grant access to the permission store, Flatpak, systemd or the private services of Kestrel and Roof. Sabine apps can declare individual objects such as `com.lantharos.Roof.Appearance@/com/lantharos/Roof/Appearance` to read the palette outside Schelf. Inside Schelf declaring the same object grants no extra calls.

An app that can't work in a sandbox says so, with a reason the person reads before allowing it:

```toml
[sandbox]
unsandboxed = true
reason = "It manages the containers Podman runs for you."
```

`sabine bundle` and `adler bundle` check the declaration and write it into every bundle, where a store or the system can read it without starting the app. Sabine's [implementation guide](https://github.com/Lantharos/Sabine/blob/main/docs/implementation-guide.md#app-sandbox) has the reference. An AppImage without a declaration gets the network, Downloads, Wayland, sound playback and the graphics card, and nothing else.

## Schelf decides

Schelf reads the declaration before it installs an AppImage and shows it in plain words, as it does for Flatpaks. What the person installs with is written to the permission store, and the sandbox reads only the store when the app starts, never the app's own files, so an update can't widen what an app was given.

- An update that asks for more waits until the person agrees. Any other update keeps what the app still asks for among what it has, plus folders the person added; what was taken away stays away.
- Removing an app clears everything the store holds for it, so another app that takes the same ID later starts from its own declaration. The same goes for a Flatpak: the drives and folders it was given are taken out of its overrides. Installing it again, from the same place or not, starts it without them, and Schelf says so before it removes the app.
- An app that asks to run unsandboxed gets the full access confirmation, with its reason, before it installs. Cancelling installs nothing. `schelf install` installs it in its sandbox instead, and `schelf trust` gives it full access. With full access it starts in your environment from systemd, not in Schelf's, and a Sabine app started that way is told with `SABINE_FULL_ACCESS` not to hold itself to its declaration.
- An app that closes within a few seconds of starting, or opens one of the stand-ins the sandbox puts where USB, HID and serial devices would be, makes Luft offer to review its access, which opens the full access confirmation.

One dialog asks before anything installs with more than a plain sandbox, wherever it comes from. A store app lists what its signed release declares. A Flathub app or Flatpak file that asks for all your files, your home folder, every device or a way out of its sandbox lists that first; one that asks for none of it installs straight away. Packages that run without a sandbox, software sources and packages nobody vouches for explain what that means in the same dialog. Nothing is fetched for a `.flatpakref` file, not even its icon, until the person chooses to install.

## The permission store

Every permission lives in the desktop portal's permission store, one table per kind. Flatpak and the AppImage sandbox keep the store out of every sandbox, even for apps given your home folder, so an app can't give itself anything. You can, and so can any program you run.

| Table | Holds |
| --- | --- |
| `full-access` | Sandboxed apps that count as you; an AppImage given full access runs without its sandbox |
| `background-clipboard` | Apps that may use the clipboard in the background. 1Password, KeePassXC and Bitwarden get yes unless answered no |
| `keyring-items` | Which saved items a sandboxed app may use, one entry per item |
| `sandbox` | The `folders` and `read-only-folders` of any sandboxed app, an AppImage's `devices`, extra `bus` names and the names it may `own`, and `network`, `downloads`, `x11` and `power` switches, and `flatpak-places`, what Luft last wrote into a Flatpak's overrides |
| `drives` | One entry per drive an app was given or refused, named after its filesystem's UUID and the drive it's on, with `read-write`, `read-only` or `no` for each app |
| `devices` | `microphone` and `camera`, which the camera portal shares |
| `window-capture` | Apps that may record windows and show notes over games, with `yes` and the time it was given |
| `location`, `background`, `notifications` and others | What apps asked for through the desktop portal |

Kestrel reads `full-access`, `background-clipboard` and `window-capture` before it starts and follows every change. An app with full access counts as unsandboxed in the Wayland protocols kept from sandboxes, in screen recording and display services, and in the shell's D-Bus services. Connections already made keep how they were sorted, so a change applies the next time the app starts. The password managers Kestrel knows get their yes the same way, as [The Vulkan compositor](/inside/desktop/vulkan-compositor/#sandboxed-apps) describes.

Settings, under Apps, shows every table, lists every Flatpak and AppImage, and takes any permission away. An app the portal allowed to start at sign-in gets an entry in `~/.config/autostart` named after its app ID, listed with the other startup apps.

## Drives and folders

Full access opens everything at once. A sandboxed app that needs one place, such as a game library on a second drive, can be given just that: a drive or a folder, to read and change or only to read, in Settings under Apps, on its page in Schelf, or with `schelf give`. It reaches the app as the real mount at the same path as outside, so files on it are as fast as anywhere else, from the next time the app opens.

- A folder is kept by its path. AppImages get it from their sandbox, Flatpak apps through their overrides.
- A drive is kept by its filesystem's UUID and the drive UDisks says it's on, built from its maker, model and serial number, never by its label or where it's mounted. A stick with the same name, or a copy of the filesystem on another drive, gets nothing. When the drive is mounted somewhere else, it follows: the AppImage sandbox looks up where it's mounted at every start, and `luft-app-drives.service` rewrites a Flatpak's overrides as drives come and go, so the old place is never left open to whatever is mounted there next.
- Only drives mounted outside the system's own filesystems count, wherever they are: under `/run/media`, `/var/mnt` or a folder Disks mounts them at.

### When an app looks for a drive

Inside a sandbox a drive the app wasn't given doesn't exist, so there's nothing to refuse and nothing to notice. Luft puts an empty folder where each such drive is mounted instead, which tells it when the app looks inside: Schelf's AppImage sandbox binds one in when it starts, and `sandbox --watch-drives` makes one in each running Flatpak sandbox, in the folders Flatpak made for that sandbox alone, through its first process, without following anything the app could have put there. The folder never holds anything. Opening it raises Roof's prompt, which names the app by its sandbox and the drive by what UDisks says, its label and size; [Roof's prompts](/inside/desktop/prompts/#drives) has the interface.

- Only an app in front, or one used in the last ten seconds, is asked, so an app that scans drives in the background never interrupts. Each drive is asked about once for each run of the app.
- **Don't allow** is the default and is kept, so the app isn't asked again and the folder isn't put there again. Giving it the drive in Settings or Schelf overrides that.
- **Allow** gives the drive to read and change, from the next time the app opens. A notification then offers to restart it, and only that button does: Schelf asks the app to quit as closing it would, the way it does for full access, then opens it again from its menu entry. The notification goes away when the app closes some other way, and the prompt when the app closes before it's answered.
- Folders in your home aren't watched: the app reaches them through the file chooser, or you give one in Settings or Schelf.

Opening the folder can be noticed, a glance at the folder holding it can't, and nothing an app does through its own code can be told apart from someone choosing the drive in it. That's why the prompt waits for the app to be in front.

## Trusting the catalog

Schelf reads one catalog from schelf.store: the store's apps, then a mirror of Flathub, as the store's [client contract](https://github.com/Lantharos/schelf-store/blob/main/docs/clients.md) describes. Fedora's apps come from the AppStream data in Luft's image, which the image's own signature covers. Every file from schelf.store is checked before it's read:

- Its `.sig` must be made by a store key listed in `trust/v1/store-keys.json`, which the root key built into Schelf must have signed. Every signature is two, Ed25519 and ML-DSA-65, and a file counts only when both hold, so a forger would have to break both.
- It carries the `path` it was signed for, so one signed file can't be served in place of another.
- Its `serial` only grows. Schelf keeps the last serial for each path in `~/.local/share/com.lantharos.schelf/serials` and never takes a lower one, so an old signed copy can't replace a newer one.
- It `expires`, and Schelf never uses an expired file, on disk or freshly sent, so a copy can't be kept alive forever. When the store can't be reached and the copy on disk has expired, Schelf says it's out of date.

A store app's own file decides what installs, and a download whose size or SHA-256 differs from the signed entry is thrown away. AppImages install with the permissions in the signed release. Flathub apps' details still come from Flathub's API, and Fedora apps' from Fedora's repositories. Extensions go through the system instead; [How extensions run](/build/extensions/how-extensions-run/) covers what's checked before one runs inside the desktop.

Anyone who publishes an app can put a video in its listing, so Schelf never decodes one itself. It starts a copy of itself with that one file and the system's own files to read, no network and no other programs in sight, and only takes finished pictures back from it.

What Schelf suggests on its first page follows from the apps you have. It works that out on your computer from the catalog it already has, and the store isn't told.

### Invited channels

Someone signed in to schelf.store in Schelf has a session the store gave through its device sign-in, kept only in [Luft Keyring](/inside/security/keyring/). For an app they're invited to, Schelf reads `invited/index/v1/apps/<id>/<channel>.json`, which holds the public releases and that channel's, and downloads files under `invited/` with the session. Nothing else gets the session. The listing goes through every check above, with its own `path` and serial, and the system only installs an extension from it when it's signed for one of that extension's paths. When the store answers `403`, the invitation was taken back, so Schelf forgets that channel and goes back to the public listing. When it answers `401`, the sign-in ended: Schelf signs out on this computer, uses the public listing meanwhile and keeps the channel for the next sign-in.

### Pulled apps

Shortly after sign-in and every hour after, `luft-app-revocations.timer` runs `schelf --check-revocations`, and Schelf checks too while it's open. It accepts `trust/v1/revocations.json` only when it's signed, unexpired and its serial isn't lower than the last one, and writes the pulled store apps to `~/.local/share/luft/blocked-appimages.json`. Their sandbox then refuses to start them and opens their page in Schelf, which explains why and offers to remove them.

### Preinstalled apps

The image keeps AppImages to add in `/usr/share/luft/preinstall` and store apps in its `store` folder, and Schelf adds each to the account once, a few seconds after signing in, so a removed app stays removed. A store app comes as its listing holding only the release the image ships, next to that release's file, and installs as a download from schelf.store would, without going online. A file whose size or SHA-256 differs from its listing isn't installed. From then on Schelf updates it like any store app.

### Apps that are part of Luft

An app in the image has its program in a folder named after its ID in `/usr/lib/luft/apps`, and that copy is the only one. Schelf leaves the ID out of schelf.store's catalog, doesn't install or update it from there, and at each sign-in removes a copy it installed for the account earlier, whose launcher would hide the system's. What the app kept in your home folder stays for the system's copy, and so do the files you chose to open with it.
