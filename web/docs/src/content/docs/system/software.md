---
title: Installing software
description: Apps from schelf.store and Flathub, AppImages, and packages from Fedora and the software sources you add, such as command-line tools, services and vendors' apps.
sidebar:
  order: 3
asks:
  - { ask: flatpak install, to: flatpak }
  - { ask: app can't see my drive, to: drives-and-folders }
  - { ask: steam library on another drive, to: drives-and-folders }
  - { ask: steam not a supported location, to: drives-and-folders }
  - { ask: app can't see my files, to: drives-and-folders }
  - { ask: give app full access, to: full-access }
  - { ask: flatseal, to: full-access }
  - { ask: install appimage, to: appimages }
  - { ask: gear lever, to: appimages }
  - { ask: install app from tar.gz, to: apps-from-archives }
  - { ask: install deb, to: apps-from-deb-files }
  - { ask: ubuntu app, to: apps-from-deb-files }
  - { ask: install command line tool, to: command-line-tools }
  - { ask: gcc, to: command-line-tools }
  - { ask: install rpm, to: command-line-tools, shared: true }
  - { ask: install an app, shared: true }
  - { ask: schelf command, to: in-the-terminal }
  - { ask: uninstall an app, to: in-the-terminal }
  - { ask: apt install, to: dnf-and-other-package-managers }
  - { ask: dnf install, to: dnf-and-other-package-managers, shared: true }
  - { ask: pacman, to: dnf-and-other-package-managers }
  - { ask: rename an app, to: app-names-and-icons }
  - { ask: change an app's icon, to: app-names-and-icons }
  - { ask: read only file system, to: what-doesnt-work }
  - { ask: why can't i change system files, to: what-doesnt-work }
---

Luft's system is a sealed image, so apps live next to it, in your account, where updates to the system can't break them and they can't break the system. Packages from Fedora, such as command-line tools, Tailscale, Docker's daemon or a vendor's app like 1Password, are added to the system as system packages, without changing the image. [Schelf](/apps/schelf/) handles all of them.

| Kind | Where it goes | Updates |
| --- | --- | --- |
| Apps and extensions from schelf.store | Your account: AppImages in their sandbox, apps built with Sabine next to Luft's own, extensions on your desktop | By themselves, a few minutes after you sign in and every six hours |
| Flatpak apps from Flathub | Your account | With each new version of Luft, or in Schelf, under Updates, or `schelf update` |
| AppImages | Your account, with a menu entry and icon | By themselves, a few minutes after you sign in and every six hours |
| Packages from Fedora and the software sources you add: command-line tools, Fedora's desktop apps, services | The system, for everyone on the computer | By themselves whenever Luft looks for updates, or in Schelf, under Updates |

Apps and command-line tools from Fedora don't need an administrator's password, in Schelf or in the terminal. Packages that change what the system does, such as a service or a driver, do.

## Flatpak

Most desktop apps come from [Flathub](https://flathub.org), and Schelf lists them next to the apps published on [schelf.store](https://schelf.store). Schelf adds Flathub the first time you install something from it and installs apps for your account. App pages explain each app's permissions in plain words, and opening a `.flatpakref` file installs that app.

The `flatpak` command works too: `flatpak install --user flathub org.example.App`.

### Drives and folders

Flatpak apps and AppImages run in a sandbox: they only see their own files and the ones you pick for them, can't read the clipboard while you're using another app, can't control other apps' windows, and can't read what other apps saved in your keyring. An app that needs one more place, such as Steam with a game library on a second drive, can be given just that place:

- When an app you're using looks inside a drive it can't use, Luft asks whether it may. Choose **Allow**, and the app sees the drive the next time it opens; a notification offers to **Restart** it now, and nothing restarts until you pick that. **Don't allow** is remembered, so it doesn't ask again.
- On the app's page in Schelf, **Drives and folders** gives it a drive or a folder, or takes one away. Settings → Apps does the same.
- In the terminal, `schelf give steam Games` gives Steam the drive called Games, and `--read-only` lets it only read.

A drive is given as the drive itself, not its name, so another stick called Games doesn't get it, and it keeps working wherever the drive is mounted. The app reaches it directly, as fast as any other app.

### Full access

A few apps need much more than a drive or a folder, such as password managers that fill and clear the clipboard or AI assistants that work with your files. For those, turn on **Full access** on the app's page in Schelf. With it, the app can:

- read, change and delete all your files
- use every device, such as USB drives, cameras and game controllers
- read what you copy, even while it's in the background
- read the passwords and keys saved in your keyring, other apps' too
- start any program as you, outside a sandbox

Apps that keep their whole home in their own folder, such as Steam, get everything too but keep that folder as their home, since finding yours in its place would confuse them. Only give full access to apps you trust. Schelf asks you to confirm, and the app gets its new access the next time it opens; if it's open, Schelf offers to restart it. Until then, opening it again, or a link it handles, goes to the copy that's running. Turning it off puts the app back in its sandbox. An AppImage keeps its settings and data in `~/.var/app/` followed by its ID either way, so nothing it saved goes missing when you switch. For a Flatpak that also undoes changes you made to its permissions with other tools, such as Flatseal.

System packages don't run in a sandbox, so they have full access already. Settings → Apps lists what every sandboxed app was allowed, and takes any of it away.

## AppImages

Open an `.AppImage` file and Schelf offers to install it. It keeps it out of your folders, in `~/.local/share/luft/appimages`, and adds it to Start with its own icon, so it opens like any other app. AppImages you set up earlier with other tools, such as Gear Lever, are picked up too.

AppImages run in a sandbox, like Flatpak apps:

- They get the internet, your Downloads folder, the graphics card, sound, notifications and windows, and keep their settings and data in a folder of their own, `~/.var/app/` followed by the app's ID.
- Your files reach them through the file chooser: what you pick is shared with the app, nothing else. Files you open with the app from Rover, drag onto it or copy and paste into it are shared the same way, in apps made with GTK, Qt 6.12 or later, Chromium or Electron 41 or later.
- Secrets they save, such as an app's sign-in, are theirs. Other sandboxed apps can't read them without you confirming.
- In Settings → Apps you can give one a drive or a folder, or USB or serial devices, or take away its Downloads folder or the internet, from the next time it opens.

An AppImage that closes right after it starts, or looks for a USB or serial device, may need more. Luft then tells you, and **Review access** opens Schelf, where you can give it full access. With full access it runs as it would without Luft, with the same settings and data it had in its sandbox.

## Apps from archives

Some apps, such as VS Code, Discord or the JetBrains IDEs, come as an archive with the app's folder inside. Open the archive in Rover and, when the folder holds an app, Schelf offers to install it. The folder moves to `~/.local/share/luft/programs` and the app joins Start with its icon. It runs as you, outside any sandbox, like a program you start yourself, and doesn't update by itself: installing a newer folder replaces the old one.

## Apps from .deb files

Some apps only come as a `.deb` file, made for Debian and Ubuntu. Open one and Schelf first looks for the same app on Flathub: when it's there, **Install from Flathub** is the better way, sandboxed and keeping itself up to date.

Otherwise, **Install the .deb anyway** installs it into Ubuntu 26.04, kept in your account in `~/.local/share/luft/ubuntu`, along with the Ubuntu software it needs. The first one downloads Ubuntu from Ubuntu's own servers, a few hundred megabytes, and only uses it once it matches what Ubuntu signed. The app gets a place in Start with its own icon and opens as quickly as any other, and links it opens go to your browser.

- It isn't sandboxed: it can read and change everything in your home folder, as it would on Ubuntu. The rest of the computer is at `/run/host`, and `flatpak-spawn --host` runs a command there. [Agent skills](/system/terminal/#agent-skills) you enable work inside as well.
- Packages that add their maker's software source when installed, as many do, get updates in Schelf. Others stay at their version until you open a newer file.
- Updating them also brings Ubuntu's own packages up to date, with their security fixes. When only those changed, Schelf shows Ubuntu 26.04 under Updates, with the app platforms.
- Apps that need drivers or system services of their own don't work this way.

## Command-line tools

Command-line tools come from Fedora and become [system packages](/system/system-packages/), for everyone on the computer. Search for them in Schelf, run `schelf install ripgrep`, or open an `.rpm` file. Their commands run in [Terminal](/apps/terminal/) like Luft's own, and they update by themselves.

A tool that only brings programs, such as `ripgrep`, `htop` or `gh`, installs without a password. One that also changes what the system does, with a service, device rules, a program that runs with more rights than whoever starts it, or a user of its own, asks for an administrator's password, and so do `.rpm` files and packages from software sources you added.

Compilers, libraries and `-devel` packages install the same way, so `schelf install gcc make` sets up a toolchain. Tools that already come with Luft, such as `fastfetch`, are part of the system, so Schelf says they're installed instead of adding a second copy.

## System packages

Services that start with the computer, device rules and vendors' apps that only ship as system packages, such as Tailscale, Docker or 1Password, go into the system the same way, as [system packages](/system/system-packages/), from Fedora or a software source you add.

## In the terminal

The `schelf` command, or `sch` for short, does the same as the app:

| Command | Does |
| --- | --- |
| `schelf install ripgrep` | Installs an app or a tool, or several at once (`schelf add` works too) |
| `schelf add alice/notes` | Installs a command-line tool from schelf.store into `~/.local/bin`, after saying who publishes it. Tools of verified publishers also go by their name alone |
| `schelf install ./app.AppImage` | Installs a `.rpm`, `.deb`, `.AppImage`, `.flatpak`, `.flatpakref` or `.flatpakrepo` file |
| `schelf remove ripgrep` | Removes something you installed |
| `schelf search image editor` | Looks on schelf.store, Flathub, in Fedora and your software sources at once, and through your AppImages |
| `schelf update` | Updates apps, AppImages, tools and system packages. Luft itself updates in [Settings](/system/updates/) |
| `schelf list` | Shows what you installed, by where it came from, and the system packages |
| `dnf install tailscale` | Installs only from Fedora or your software sources, several packages in one go, also by a command they bring ([more](/system/system-packages/)) |
| `schelf repo add copr:scottames/ghostty` | Adds a software source for system packages, after showing its key ([more](/system/system-packages/#software-sources)) |
| `schelf info gimp` | Shows the details from every place that has it |
| `schelf trust 1password` | Gives a Flatpak app or an AppImage [full access](#full-access), after warning you and asking first |
| `schelf untrust 1password` | Puts it back in its sandbox |
| `schelf give steam Games` | Lets a Flatpak app or an AppImage use one [drive or folder](#drives-and-folders), named as Schelf shows it or by its path; `--read-only` only to read. Without a drive or folder, shows what the app has and the drives you can give it |
| `schelf take steam Games` | Takes a drive or folder away again |
| `schelf publish`, `check`, `login` and the rest | Put your own apps on schelf.store, as its [command reference](https://schelf.store/docs/cli) describes |

A name schelf.store has comes from there, and when it has both an app and a tool by that name, Schelf asks which one you mean. Otherwise, when it's both on Flathub and in Fedora, a desktop app comes from Flathub and a command-line tool from Fedora. If that still leaves a choice, Schelf asks which one you mean. `--store` or `--flathub` picks the place yourself, `dnf install` takes Fedora's package, `-y` goes ahead without asking, and `schelf --help` lists everything. Before an app from schelf.store or a tool installs, the command shows what it can use, then asks once for everything you named.

Installing, updating or removing several things lists each on a line of its own, with how far its download got, its size and speed, and works on three at a time, starting the next as soon as one finishes. Downloads run side by side; putting things in place goes one at a time, since package managers and your account's apps can only take one change at once. System packages, `.deb` apps and Flatpak apps for everyone do all their work in that one-at-a-time step, and the system packages you name in one command go in together. When one fails the rest carry on, the summary at the end names what didn't work, and the command exits with an error.

While the Schelf app is open, the command hands its work to the app, so both show the same progress and share the app's queue, which works on three things at a time too. Otherwise the command does the work itself, and waits if the app or another terminal is already changing your software.

The same command runs on other Linux systems too, where `curl -fsSL https://schelf.store/install | sh` puts it in `~/.local/bin` and it keeps itself up to date. There it installs apps from schelf.store as AppImages in your account, without a sandbox, and apps from Flathub when Flatpak is installed. Fedora's packages, extensions and full access say they need Luft.

When its output goes to another program instead of a terminal, `search` and `list` print one line per entry with the fields separated by tabs, nothing is coloured, and progress is told one line at a time instead of redrawn. `NO_COLOR` and `TERM=dumb` do the same in a terminal.

| Exit code | Means |
| --- | --- |
| 0 | Done, or nothing needed doing |
| 1 | Something couldn't be installed, removed or updated |
| 2 | The command was wrong, or Schelf needed an answer it couldn't ask for |
| 3 | Nothing by that name was found or installed, or you aren't signed in to schelf.store |
| 4 | schelf.store waits for you to approve something in the browser |
| 5 | You said no when asked, or an approval was declined or expired |
| 130 | Stopped with Ctrl+C |

### dnf and other package managers

Typing `dnf install`, `apt install`, `pacman -S` or `zypper in` asks whether to install it with Schelf instead, and does so if you agree:

```
$ dnf install ripgrep
Luft installs this with Schelf. Install ripgrep? [Y/n]
```

Removing and searching work the same way. `dnf copr enable` and `dnf config-manager addrepo --from-repofile` add a [software source](/system/system-packages/#software-sources) with Schelf. Asking to upgrade the system points to Settings, and read-only commands such as `dnf info`, `dnf list`, `dnf provides`, `dnf repoquery` and `dnf download` work normally.

Install scripts work too. `dnf install` in a script, as in `sudo dnf install -y gcc make`, installs exactly those packages from Fedora as system packages, and `.rpm` files and their addresses the way opening them would. Like dnf, it only asks first without `-y`. With `sudo`, Schelf still works as you, and asks for an administrator's password only when the packages need one.

### Installing into /usr/local

Programs you install by hand, or with an install script such as `curl … | sh`, go into `/usr/local`, as on any Linux. It's kept in `/var/usrlocal`, so they stay through every update and going back to an earlier version of Luft. Only an administrator can write there.

`/usr/local`, `/srv` and the containers root runs are on the encrypted drive. They're there from the first sign-in after a restart, so what's in them isn't available on the login screen before that.

A service of your own goes into `/usr/local/lib/systemd/system`, since `/etc/systemd` always comes from Luft. A link next to it has it start at the first sign-in after each restart, in place of `systemctl enable`:

```sh
sudo install -Dm644 -t /usr/local/lib/systemd/system my-server.service
sudo mkdir -p /usr/local/lib/systemd/system/multi-user.target.wants
sudo ln -s ../my-server.service /usr/local/lib/systemd/system/multi-user.target.wants/
sudo systemctl daemon-reload
sudo systemctl start my-server
```

What the service stores in its `StateDirectory=`, or in a folder of `/var/lib`, `/var/cache` or `/var/log` with its name, is encrypted from the next start on. For any other folder in `/var`, add its path to `/usr/local/etc/luft/encrypted-folders`, one per line, and restart. A folder you replaced with a link, for example to a bigger drive, stays that way, and what's behind the link isn't encrypted. The folder of a `StateDirectory=` can't be a link, since systemd doesn't start the service then. Once a folder is encrypted, a link in its place is removed at the next start. An account the service needs goes into a file in `/usr/local/lib/sysusers.d`. To give it a group Luft already has, such as `dialout`, put `SupplementaryGroups=dialout` in the service.

If a folder can't be put on the encrypted volume, the service doesn't start, so it can't write there unencrypted. `journalctl -b -t packager` says which folder it was and why. Restart after fixing it.

## App names and icons

Any installed app can have a name and an icon of your own. Open the app in Schelf and choose **Rename** next to **Name**; the new name shows in Start, search, the taskbar and the Luft apps, and an empty name brings back the app's own.

Choose **Change** next to **Icon** to pick a PNG or SVG image. Luft draws the glyph that the Tinted, Clear and Monochrome icon styles use from it, or you can choose **Change** next to **Symbolic icon** to give it an SVG of your own. **Reset** puts back the icons the app came with. App updates don't replace any of this: names are kept in `~/.local/share/luft/app-names`, icons in `~/.local/share/luft/app-icons` and symbolic icons in `~/.local/share/icons/hicolor/symbolic/apps`.

## Starting apps when you sign in

Settings, under Apps, starts the apps you add to its startup list each time you sign in, the way each app asks to be started then, such as without a window. An app in the list starts the same way its icon in Start does, even after an update, a move or a change to its sandbox, and turning it off stays off. Removing an app, of any kind, takes it out of the list too.

## Fonts and cursors

- Fonts install from [Magpie](/apps/magpie/) into `~/.local/share/fonts`.
- Find more cursor themes in **Settings** → **Appearance** → **Cursor themes** → **Get cursors**.

## What doesn't work

`dnf install` doesn't change the system itself, by design: the system is the same signed image on every computer, so it can be checked at every start and updated or rolled back as a whole. That's why `dnf install` hands over to Schelf, and why system packages sit beside the image rather than inside it. Drivers and the rest of the system come with Luft's updates.
