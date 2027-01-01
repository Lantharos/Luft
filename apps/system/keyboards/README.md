# Keyboards

Keyboards makes your own keyboard layouts, dead keys and input methods for Luft, and imports and exports them in the usual formats. Using it is described in [the docs](https://docs.luft.computer/apps/keyboards/).

## Build and run

The interface and the code between it and the library are in `adler`. `desktop` is the library that reads, writes and tries out layouts and input methods, with the `luft-input-methods` program that IBus types with. [`apps/native`](../../native) builds the app:

```sh
cd ../../native
bun install
bun run preview keyboards
```

What you make there is saved with your own layouts.

| Folder in `adler` | Holds |
| --- | --- |
| `board` | The drawn keyboard |
| `layout`, `method` | Editing a layout, and an input method |
| `entries` | The tiles for replacements, words and dead key results |
| `try` | The fields to try what you made |
| `view` | Looking at a layout without changing it |
| `dialogs` | New layouts and input methods, characters, dead keys and details |
| `state` | What's open, what there is, and requests to the library |

Keyboards opens the `luft-keyboards:` links that Settings and the desktop [use to show a layout](https://docs.luft.computer/build/links/#keyboards). Opening a layout or input method file with it imports the file.

The input method format and where everything is kept are in [Keyboards](https://docs.luft.computer/apps/keyboards/#input-methods).
