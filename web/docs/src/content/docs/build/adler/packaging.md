---
title: Packaging Adler apps
description: "Make an AppImage, deb, rpm or archive of an Adler app, build them on GitHub, publish on Schelf and say where updates are."
---

`adler bundle` builds the app and packs it. Each package holds the whole app in one program, with the interface, the icons and the script engine inside, so there is nothing to install next to it.

```sh
adler bundle
adler bundle --target appimage,deb,rpm,tar
```

Packages go to `target/release/bundle`, or to the folder `--out` names. `--json` writes what was made to standard output, for scripts.

| Target | For | To make one you need |
| --- | --- | --- |
| `appimage` | Any distribution, and [Schelf](#publish-on-schelf). The default. | An internet connection the first time |
| `deb` | Debian, Ubuntu and their relatives | `dpkg-deb`, and a `maintainer` in App.toml |
| `rpm` | Fedora, openSUSE and their relatives | `rpmbuild` |
| `tar` | Unpacking into `~/.local` or `/usr/local` | Nothing |

The to-do list that `adler new` makes is a 22 MB AppImage. Most of it is V8, which runs the interface.

## Describe the app

What the system and stores show about the app comes from `App.toml`:

```toml
[app]
id = "io.github.ada.Notes"
name = "Notes"
version = "1.2.0"
description = "Write things down"
icon = "icon.svg"
categories = ["Office"]
maintainer = "Ada Lovelace <ada@example.org>"
```

One icon is enough, as an SVG or a PNG of at least 512 pixels. Every size the system wants is drawn from it. Packages also carry a desktop entry, file types and AppStream metadata, all of them written from this file.

## Where it runs

Apps need a graphics driver with Vulkan 1.4 and a Wayland desktop with explicit sync, which GNOME has since 46 and KDE Plasma since 6.1. They also use the system's Fontconfig and C library, and both are on every desktop. Dates and numbers follow the person's language wherever the app runs, because the language data is part of the app.

An app runs on systems whose C library is at least as new as the one it was built with. Built on Ubuntu 24.04, it runs there and on everything newer, such as Debian 13 and Fedora 40. `adler bundle` says so when your computer is newer than that, and the workflow below builds on Ubuntu 24.04 for you.

## Build on GitHub

Adler has a workflow that builds and checks the app for x86_64 and aarch64. Call it from one of your own, and the packages are in the run's artifacts:

```yaml title=".github/workflows/release.yml"
name: Release
on:
  push:
    tags: ["v*"]
jobs:
  build:
    uses: Lantharos/Adler/.github/workflows/release-app.yml@main
    with:
      targets: appimage,deb,rpm
```

Commit `Cargo.lock` and `bun.lock`, which decide the versions it builds with. If the app needs more Ubuntu packages to build, list them in `linux_packages`. If it isn't at the top of the repository, name its folder in `app`.

## Publish on Schelf

Run `schelf init` in the app's folder. It reads `App.toml`, claims the app's id and writes a workflow that builds the AppImage and sends it to [schelf.store](https://schelf.store). `schelf check` looks the result over before you push. The [command reference](https://schelf.store/docs/cli) has the rest.

On Luft, AppImages run in a [sandbox](/build/sandbox/app-sandbox/). What the app may reach beyond it is in `[sandbox]` in `App.toml`, and [App permissions](/build/sandbox/app-permissions/) lists what you can ask for. People see it before they install the app.

## Updates

An Adler app never updates itself. Whatever installed it does:

- **Schelf** updates the apps it installed. You don't set anything up for it.
- **Package managers** update a deb or rpm from a repository that has it.
- **An AppImage someone downloaded** is updated by Luft and by AppImage managers, if it says where its next version is.

For that last one, name the place in `App.toml`. With releases on GitHub:

```toml
[updates]
provider = "github"
repository = "ada/notes"
```

Or with any web server, where the file at `url` is always the newest version's:

```toml
[updates]
provider = "http"
url = "https://example.org/notes/Notes.AppImage.zsync"
```

`adler bundle` then makes a `.zsync` file next to the AppImage. Upload both. Thanks to it, an update only downloads the parts that changed.
