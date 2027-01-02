# Magpie

Magpie shows photos, videos, music, PDFs and fonts: one file on its own, or the whole library. Using it is described in [the docs](https://docs.luft.computer/apps/magpie/).

[`apps/native`](../../native) builds the app:

```sh
cd ../../native
bun install
bun run preview magpie "$HOME/Pictures"
```

After changing a command in `app/backend`, `ADLER_BINDINGS=write cargo run --bin magpie` writes `app/commands.ts` again.

| Folder in `app` | Holds |
| --- | --- |
| `shell` | The window around what's open: top bar, dock, keys, menus, full screen and size |
| `library` | Pictures, Videos, Music and Documents, and looking through a folder |
| `photo`, `video`, `music`, `document`, `font` | How each kind of file is shown |
| `playback` | What videos and music share |
| `backend` | The commands the interface calls |

`desktop` reads the files themselves: photos and their details, PDFs, fonts, tags, and the media controls of the desktop. Videos and music play through [`apps/native/src/playback`](../../native/src/playback).
