---
title: Packaging Adler apps
description: "Make an AppImage, deb, rpm or archive of an Adler app, build them on GitHub, publish on Schelf and say where updates are."
---

`adler bundle` builds the app and packs it. Each package holds the whole app, with its interface and the engine that runs it, so there is nothing to install next to it.

```sh
adler bundle
adler bundle --target appimage,deb,rpm,tar
```

Packages go to `target/release/bundle`, or to the folder `--out` names. `--json` writes what was made to standard output, for scripts.

| Target | For | To make one you need |
| --- | --- | --- |
| `appimage` | Any distribution, and [Schelf](#publish-on-schelf). The default. | Nothing |
| `deb` | Debian, Ubuntu and their relatives | `dpkg-deb`, and a `maintainer` in App.toml |
| `rpm` | Fedora, openSUSE and their relatives | `rpmbuild`, and a `license` in App.toml |
| `tar` | Unpacking into `~/.local` or `/usr/local` | Nothing |

The first time, `adler bundle` fetches the tool that makes AppImages and the language data, and keeps them for later.

The to-do list that `adler new` makes is a 25 MB AppImage. Most of it is V8, which runs the interface.

## Describe the app

What the system and stores show about the app comes from `App.toml`:

```toml
[app]
id = "io.github.ada.Notes"
name = "Notes"
version = "1.2.0"
description = "Write things down"
homepage = "https://example.org/notes"
publisher = "Ada Lovelace"
icon = "icon.svg"
categories = ["Office"]
license = "MIT"
maintainer = "Ada Lovelace <ada@example.org>"
```

One icon is enough, as an SVG or a PNG of at least 512 pixels. Every size the system wants is drawn from it. Packages also carry a desktop entry, the file types the app opens and, once it names a `homepage`, the AppStream metadata that software centers read. All of it is written from this file.

## Where it runs

Apps need a graphics driver with Vulkan 1.4 and a Wayland desktop with explicit sync, which GNOME has since 46 and KDE Plasma since 6.1. They also use the system's Fontconfig and C library, and both are on every desktop. Dates, numbers and sorting follow the person's language wherever the app runs, because every package has the data for all of them.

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

An app that needs something only a newer Luft has says so in `App.toml`:

```toml
[luft]
minimum = "1.2"
```

A nightly is written like `"1.2-nightly.21"`, and comes before the release it leads to. Schelf offers the newest release the computer's Luft can run, and says which Luft the app needs when there is none.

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
