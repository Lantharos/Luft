# Keyboards

Keyboards makes your own keyboard layouts, accents and input methods for Luft, and imports and exports them in the usual formats. Using it is described in [the docs](https://docs.luft.computer/apps/keyboards/).

## Build and run

The interface is in `adler`, and the commands it gives to the library are in `adler/backend`. `desktop` is the library that reads, writes and tries out layouts and input methods, with the `luft-input-methods` program that IBus types with. [`apps/native`](../../native) builds the app:

```sh
cd ../../native
bun install
bun run preview keyboards
```

After a change to a command, a topic or a message, `ADLER_BINDINGS=write cargo run --bin keyboards` writes `adler/commands.ts` again.

What you make there is saved with your own layouts.

| Folder in `adler` | Holds |
| --- | --- |
| `board` | The drawn keyboard |
| `layout`, `method` | Editing a layout, and an input method |
| `entries` | The tiles for replacements, words and accent results |
| `try` | The fields to try what you made |
| `view` | Looking at a layout without changing it |
| `dialogs` | New layouts and input methods, characters, accents and details |
| `state` | What's open, what there is, and what Keyboards was opened with |
| `backend` | The commands, and what the interface follows |

Keyboards opens the `luft-keyboards:` links that Settings and the desktop [use to show a layout](https://docs.luft.computer/build/links/#keyboards). Opening a layout or input method file with it imports the file.

The input method format and where everything is kept are in [Keyboards](https://docs.luft.computer/apps/keyboards/#input-methods).
