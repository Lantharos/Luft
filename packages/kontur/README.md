# Kontur

The interface kit for [Luft’s Adler apps](../../apps/native): windows, pages, controls, dialogs and menus. The [Kontur guide](https://docs.luft.computer/build/kontur/) covers when to use each part.

| Folder | Holds |
| --- | --- |
| `window` | The window frame, sidebar and page transitions |
| `scroll` | Scrolling views and their scrollbar |
| `list` | Lists and grids of any length, with selection |
| `layout` | Sections, rows, tiles and page states |
| `controls` | Buttons, switches, dropdowns, sliders and icons |
| `graph` | Lines through values that keep arriving |
| `input` | Text, password and search fields |
| `color` | The colour dialog and conversions |
| `media` | App icons and avatars |
| `text` | Text people can select, with links and code in it |
| `overlay` | Dialogs, menus and messages |
| `theme` | Colours, motion, text and the desktop’s appearance |
| `gallery` | An app that shows every part |

Run `bun run preview kontur` in `apps/native` to open the gallery. Its menu switches between light and dark, square corners, high contrast and larger text. Add new parts to it.
