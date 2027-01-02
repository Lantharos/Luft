# Terrarium

Luft's virtual machines app. It shows the machines of the [machines service](../../../services/machines) live, straight from QEMU's D-Bus display, and makes, snapshots, copies and deletes them. [Terrarium](https://docs.luft.computer/apps/terrarium/) covers using it and [Virtual machines](https://docs.luft.computer/inside/system/machines/) how it works.

The interface and the commands it calls are in `adler`. `desktop` is the library that speaks to QEMU's display. [`apps/native`](../../native) builds the app:

```sh
cd ../../native
bun install
bun run preview terrarium
```

After changing a command in `adler/backend`, `ADLER_BINDINGS=write cargo run --bin terrarium` writes `adler/commands.ts` again.

| Folder in `adler` | Holds |
| --- | --- |
| `home` | Every machine with a picture of its screen |
| `machine` | One machine: its screen, the buttons above it and its snapshots |
| `dialogs` | New machines, settings and questions |
| `state` | What's open, and what the machines are like |
| `backend` | The Rust side: the commands, following the service, and the screen with its keyboard and pointer |
