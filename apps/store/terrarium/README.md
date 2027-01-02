# Terrarium

Luft's virtual machines app. It shows the machines of the [machines service](../../../services/machines) live, straight from QEMU's D-Bus display, and makes, snapshots, copies and deletes them. [Terrarium](https://docs.luft.computer/apps/terrarium/) covers using it and [Virtual machines](https://docs.luft.computer/inside/system/machines/) how it works.

## Build and run

Terrarium is built with [Adler](https://github.com/Lantharos/Adler), which goes next to Luft with Kontur, Kestrel and Sabine, as [Building Luft](https://docs.luft.computer/inside/building/#apps) says. From this folder, `adler dev` runs it, `adler check` looks for mistakes and `adler bundle --target appimage` makes what schelf.store gets. The machines service trusts the installed Terrarium only, so one you run from here asks before it touches machines of yours.

| Folder in `app` | Holds |
| --- | --- |
| `home` | Every machine with a picture of its screen |
| `machine` | One machine: its screen, the buttons above it and its snapshots |
| `dialogs` | New machines, settings and questions |
| `state` | What's open, and what the machines are like |

| In `src` | Holds |
| --- | --- |
| `display` | QEMU's D-Bus display: the picture, keyboard and pointer |
| `screen` | The open machine's screen in the window |
| `library.rs`, `machines.rs`, `pictures.rs` | Following the service, the commands and the pictures of machines |
| `window.rs` | A machine in a window of its own |
