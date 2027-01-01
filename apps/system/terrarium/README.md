# Terrarium

Luft's virtual machines app. It shows the machines of the [machines service](../../../services/machines) live, straight from QEMU's D-Bus display, and makes, snapshots, copies and deletes them. [Terrarium](https://docs.luft.computer/apps/terrarium/) covers using it and [Virtual machines](https://docs.luft.computer/inside/system/machines/) how it works.

The interface and the code between it and the service are in `adler`. `desktop` is the library that speaks to QEMU's display. [`apps/native`](../../native) builds the app:

```sh
cd ../../native
bun install
bun run preview terrarium
```

| Folder in `adler` | Holds |
| --- | --- |
| `home` | Every machine with a picture of its screen |
| `machine` | One machine: its screen, the buttons above it and its snapshots |
| `dialogs` | New machines, settings and questions |
| `state` | What's open, the machines, and requests to the service |
| `backend` | The Rust side: following the service, and the screen with its keyboard and pointer |
