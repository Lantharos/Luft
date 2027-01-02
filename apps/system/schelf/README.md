# Schelf

Schelf is where you get apps on Luft. Its catalog is [schelf.store](https://schelf.store): the store's own apps and extensions, then Flathub's apps from the store's mirror, then Fedora's desktop apps from the AppStream data in Luft's image. It installs, updates and removes them, AppImages, and packages from Fedora, command-line tools among them, as system packages. System updates live in Settings, so Schelf only shows apps. Using it is described in [the docs](https://docs.luft.computer/apps/schelf/), and the code it shares with Settings is in [packages/system/software](../../../packages/system/software/README.md).

| Source | Installed for |
|--------|---------------|
| schelf.store | Your account: AppImages in `~/.local/share/luft/appimages` in the AppImage sandbox with the access they declare, Sabine apps through Sabine's service, extensions in `/var/lib/luft/extensions/<uid>` when approved to run inside Luft and in `/var/lib/luft/sandboxed-extensions/<uid>` otherwise, installed by the system packages service |
| Flathub | Your account; Flathub is added on first use |
| AppImage | Your account, in `~/.local/share/luft/appimages`, with a menu entry, icon and automatic updates, running in a sandbox |
| App folders from archives | Your account, moved to `~/.local/share/luft/programs/<id>`, with a menu entry and icon, running outside any sandbox; a newer folder replaces the old one |
| `.deb` files | Your account, in Ubuntu 26.04 kept in `~/.local/share/luft/ubuntu` and started through bubblewrap, with menu entries and icons copied out, unless the app is on Flathub too, which Schelf offers first |
| Fedora packages, such as command-line tools, and `.rpm` files | Everyone, as system packages merged over Luft's image as a system extension and rebuilt with each update ([how](https://docs.luft.computer/inside/system/system-packages/)), from Fedora and added software sources such as a vendor's RPM repository or a COPR; plain command-line tools without a password |

## Build and run

The interface and its backend are in `adler`, on top of the library in `desktop`. [`apps/native`](../../native) builds them:

```sh
cd ../../native
bun install
bun run preview schelf
```

| Folder in `adler` | Holds |
| --- | --- |
| `backend` | The Rust side: what the interface can ask for, the windows, and the queue that installs, updates and removes |
| `store`, `discover`, `browse`, `product` | What the store offers, from the front page to one app |
| `management`, `updates`, `options` | What's installed, its updates and what can be set for each app |
| `permissions` | What an app can use, in words |
| `extensions` | The pages and settings of desktop extensions |
| `installer` | The window for a file |
| `developer` | The pages for people who publish on schelf.store |

Downloads and changes go through plans: the backend names what can be installed, updated or removed, and the interface only asks it to run one of those names.

`schelf:` links open in the running store window. Each local path or file URL opens its own installer. You can close the store and keep the installers open. All windows share one software queue.

In a normal session, opening a program you already approved runs it if the file is unchanged. The isolated preview always shows it for review and disables Run.

The developer view reads schelf.store's publisher API through `publish`. The `store` example of the desktop crate serves a stand-in publisher with someone signed in, on a session bus and home of its own. The top of `desktop/examples/store/main.rs` explains how to start a debug build against it.

Schelf is the app for `.flatpak`, `.flatpakref`, `.deb`, `.flatpakrepo`, `.rpm` and `.AppImage` files, each opened in a small install window of its own, as is a folder holding an app, which Rover hands over after extracting an archive, and for `schelf:` links (`schelf:app/<id>`, `schelf:updates`, `schelf:installed`, `schelf:extensions`, `schelf:search?<query>`).

## Command line

The `schelf` command, with `sch` linked to it in Luft's image, is its own program in `cli`: `install`, `remove`, `search`, `update`, `list`, `info`, `trust`, `untrust` and `repo`, described in [the docs](https://docs.luft.computer/system/software/#in-the-terminal), and the publishing commands from `publish`, such as `login`, `check` and `publish`. It hands anything else, such as a file or a `schelf:` link, to the app. What both install, update and remove is in `core`. The command has no Sabine or GTK in it, so it builds as one static program that also runs on other Linux systems, where it installs schelf.store apps as AppImages, Flathub apps when Flatpak is there, and says what needs Luft. Each nightly publishes it on schelf.store as the tool `lantharos/schelf`, from `cli/schelf.toml`.

```sh
cargo run -p schelf-cli -- search notes
cargo build --release --target x86_64-unknown-linux-musl -p schelf-cli
```

While the app runs, it owns `com.lantharos.Schelf` on the session bus. The `com.lantharos.Schelf1` interface at `/com/lantharos/Schelf` takes an operation as JSON with `Start` (a key, title and job) and stops it with `Cancel`; `Changed` and `Finished` signals report on it. Apps in a Flatpak sandbox can't call it unless they have full access. The command hands its work to the app this way, so both share one queue. Without the app, it runs the work itself. Either way every job holds the account's software lock from `packages/system/software` while it changes anything.

How Schelf reads schelf.store, adds the preinstalled apps and keeps apps updated in the background is in [App permissions](https://docs.luft.computer/build/sandbox/app-permissions/).
