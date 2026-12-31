# Luft

Luft is an operating system for PCs, built on Fedora. It has its own desktop, its own apps and a startup that's signed from the moment you press the power button. It ships as one sealed image that updates as a whole and can always go back to the version before.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="web/docs/src/assets/shots/desktop-light.webp">
  <img src="web/docs/src/assets/shots/desktop.webp" alt="The Luft desktop with Rover, Terminal and Settings">
</picture>

## What makes it different

- **Its own desktop.** Built on Kestrel, Roof and Adler: a taskbar, Start with search across apps, settings and the text of your files, quick settings, snap layouts, and a board where windows sit side by side on an endless canvas. Its colors come from your wallpaper, and the apps follow.
- **Its own apps.** Settings, Rover for files, Magpie for photos, videos, music and PDFs, Mailman for mail, Draft for text and code, Terminal for the command line, Schelf for everything else from Flathub and AppImages.
- **Updates you don't think about.** The system updates as a whole at the next restart. If a new version doesn't start, Luft goes back to the one that did.
- **A startup you can trust.** Secure Boot can stay on, every account's files are encrypted and open with that person's password, a keyring keeps your passwords and keys, and new USB devices wait while the screen is locked.
- **Easy to try.** Meet Luft gets a Windows or Linux PC ready without a USB stick, and Luft installs on a drive of its own or next to Windows or another Linux.

<p>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="web/docs/src/assets/shots/gust-panel-light.webp">
    <img src="web/docs/src/assets/shots/gust-panel.webp" alt="Start" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="web/docs/src/assets/shots/quick-settings-light.webp">
    <img src="web/docs/src/assets/shots/quick-settings.webp" alt="Quick settings" width="49%">
  </picture>
</p>

## Get Luft

- **[luft.computer](https://luft.computer)** shows what Luft is like, and its [download page](https://luft.computer/download) has Meet Luft and the USB stick images.
- **[docs.luft.computer](https://docs.luft.computer)** covers trying it, installing it and everything after.
- **[get.luft.computer](https://get.luft.computer/nightly/latest.json)** hosts the files themselves, each with a `.sha256` next to it. `nightly/latest.json` names the newest ISO.

Luft needs a 64-bit PC with UEFI. A TPM 2.0 is optional and lets Luft check how the computer started.

## Status

Luft is young. There's no stable release yet: the downloads are nightly builds of `main`, and systems installed from them keep following the nightlies. Expect rough edges, and keep a backup of anything you care about.

## What's in this repository

| Folder | What it is |
| --- | --- |
| [`os`](os/README.md) | The system image, the USB stick and VMs to try them in |
| [`desktop`](desktop) | Desktop session launchers, schemas, assets, compositor wrapper and pinned stack revisions (`Kestrel`, `Roof`, `Adler`) |
| [`apps`](apps) | Luft's apps: `system` for the ones in the image, Install Luft among them, and `store` for the ones on schelf.store, Meet Luft among them |
| [`extensions`](extensions) | Luft's own desktop extensions, such as Seasons |
| [`packages`](packages) | Code and assets the apps and services share: the native app shell, D-Bus, translations, cursors, Mochi symbols, libraries for the system's parts in `system` and the UI kit in `web` |
| [`services`](services) | Luft's own system and session services: settings, search, session manager, portal, post, watchdog, updates, sleep, online accounts, dictation, Windows next to Luft and app thumbnails |
| [`sushi`](sushi/README.md) | The Sushi boot splash and the SushiBoot boot menu |
| [`security`](security/README.md) | Secure Boot, trusted startup, encrypted homes, greeter, keyring and USB protection |
| [`web`](web) | The [website](web/site/README.md), the [docs](web/docs/README.md) and what they [share](web/shared/README.md) |

Each folder's README says what it is and how to build it.

## Building and contributing

[Building Luft](https://docs.luft.computer/inside/building/) sets up a development machine and runs Kestrel in a window, the apps on their own, and the image and USB stick in VMs. [How Luft fits together](https://docs.luft.computer/inside/architecture/) is the place to start reading, and [Contributing](https://docs.luft.computer/inside/contributing/) covers how to send changes. Problems and ideas go in [the issues](https://github.com/Lantharos/Luft/issues).

## Translating

<a href="https://babblebird.dev/p/lantharos/luft"><picture><source media="(prefers-color-scheme: dark)" srcset="https://babblebird.dev/api/badge/help.svg?theme=dark"><img alt="Help translate on Babblebird" src="https://babblebird.dev/api/badge/help.svg"></picture></a>

Luft is translated on [Babblebird](https://babblebird.dev), in the browser, with no programming needed: sign in, pick Luft and your language, and translate with checks, the glossary and earlier translations at hand. The work comes back here as one pull request, and Serbian in Latin script is made from the Cyrillic automatically. [Translating Luft](https://docs.luft.computer/inside/translating/) covers the rest.

## License and credits

Luft is licensed under the GNU General Public License, version 3 or later ([`LICENSE`](LICENSE)).

- Luft is built on [Fedora](https://fedoraproject.org) and [bootc](https://bootc-dev.github.io/bootc/), and its apps on [Sabine](https://github.com/Lantharos/Sabine).
- [Open Runde](https://github.com/lauridskern/open-runde) and [Maple Mono](https://github.com/subframe7536/maple-font) are under the SIL Open Font License, in `packages/web/ui/fonts`.
- Emoji are [Twemoji](https://github.com/jdecked/twemoji), © Twitter, Inc. and other contributors, under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/), built into a color font in `os/image/parts/stages/twemoji.sh`.
- Terminal reads what programs print with libghostty-vt from [Ghostty](https://ghostty.org), under the MIT License.
- [Helium](https://helium.computer), the default browser, is GPL-3.0 and comes unchanged from [its releases](https://github.com/imputnet/helium-linux/releases).
- The photo wallpapers are from [Unsplash](https://unsplash.com/license), credited in [`CREDITS`](os/image/files/usr/share/backgrounds/luft/CREDITS).
