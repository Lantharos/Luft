# Barometer

Barometer is Luft's system monitor and task manager: apps and processes with their processor, memory, disk and graphics use, and live graphs for the hardware. Kestrel opens it with `Ctrl+Shift+Esc`. Using it is described in [the docs](https://docs.luft.computer/apps/barometer/).

## Build and run

The interface and the commands it calls are in `adler`. `desktop` is the library that measures the computer and ends, pauses and reprioritizes what runs. [`apps/native`](../../native) builds them:

```sh
cd ../../native
bun install
bun run preview barometer
```

It shows this computer's own processes, and ending one really ends it. After changing a command in `adler/backend`, `ADLER_BINDINGS=write cargo run --bin barometer` writes `adler/commands.ts` again.

| Folder in `adler` | Holds |
| --- | --- |
| `monitor` | What was measured, as far back as the graphs go |
| `tasks` | The list of apps and processes, with what can be done to them |
| `resources` | The pages for the processor, memory, graphics, drives, networks and battery |
| `backend` | The Rust side: the commands, and the settings |

Settings are kept in `~/.config/barometer/settings.json`. `barometer barometer:APP` opens it at an app, which the taskbar's menu uses.
