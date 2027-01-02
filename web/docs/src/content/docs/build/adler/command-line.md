---
title: The adler command
description: "Start an Adler app, see changes as you save them, check it and put it in the menu while you work on it."
---

`adler` makes, runs, checks and packs apps written with [Adler](/build/adler/). It needs Rust, [Bun](https://bun.sh) and the headers of Fontconfig, which are `fontconfig-devel` on Fedora and `libfontconfig1-dev` on Debian and Ubuntu.

```sh
cargo install --git https://github.com/Lantharos/Adler adler-cli
adler new notes
cd notes
adler dev
```

Every command works from any folder inside the app, and takes the app's folder if you're somewhere else.

## Start an app

`adler new` makes a small to-do list to go on from, with its interface built from [Kontur](/build/kontur/).

| Option | What it does |
| --- | --- |
| `--plain` | Leaves Kontur out, so you draw every control yourself |
| `--id org.example.Notes` | Sets the app's id. Pick one from a domain or account of yours before you publish, since it can't change afterwards. |
| `--no-install` | Leaves getting the packages from npm and GitHub to you |

| File | Holds |
| --- | --- |
| `App.toml` | The app's id, name, icon, window and [permissions](/build/sandbox/app-permissions/) |
| `src/main.rs` | The Rust side: commands the interface calls and topics it follows |
| `app/main.tsx` | The interface |
| `app/commands.ts` | The Rust side as TypeScript sees it. Adler writes it, and you commit it. |
| `adler.config.ts` | Kontur, your own colours and constants for the interface |
| `locales/en/app.ftl` | The app's texts in [Fluent](https://projectfluent.org). Add a folder for each language you translate them to. |

## Work on it

`adler dev` builds the app, opens it and follows your changes until you close its window or press Ctrl+C.

| You save | What happens |
| --- | --- |
| The interface or `adler.config.ts` | The open window shows it, within a fraction of a second. The Rust side keeps running, so the app's data stays as it was. |
| A text in `locales` | The open window shows it, and `app/commands.ts` knows about new messages |
| Rust code, `App.toml` or `Cargo.toml` | The app is built again and restarts |
| The icon | The menu shows it, if the app is [in the menu](#put-it-in-the-menu) |

Mistakes show up with their file and line. Until you fix one, the last version that worked stays open.

What comes after `--` goes to the app, as if it was opened with it:

```sh
adler dev -- ~/Documents/list.md
```

While you work on it, the app's id ends in `.dev`. It keeps its data apart from the copy you installed, and both can be open at once.

## Put it in the menu

`adler install` adds the app to the menu as *Notes Dev*, with its icon and file types, so you can try opening files and links with it. It starts with `adler dev`, so it's always what you last saved. `adler uninstall` takes it out again.

## Check it

```sh
adler check
```

This builds the Rust side and compares `app/commands.ts` with it, checks the interface's types and classes, and reads `App.toml`, the icon and the messages in every language. It says how many messages are left to translate, and fails only on mistakes, so it fits in CI.

## All commands

| Command | What it does |
| --- | --- |
| `adler new` | Starts an app in a new folder |
| `adler dev` | Runs the app and shows changes as you save them |
| `adler check` | Looks for mistakes |
| `adler bindings` | Writes `app/commands.ts`. `--check` fails if it's out of date instead. |
| `adler build` | Builds the program as people get it |
| `adler bundle` | [Packs the app](/build/adler/packaging/) for people to install |
| `adler install`, `adler uninstall` | Puts the app in the menu and takes it out |
| `adler icon` | Writes the icon in every size the system shows it in, to look at or use elsewhere |
| `adler info` | Shows what's known about the app, and the versions of the tools on this computer |
