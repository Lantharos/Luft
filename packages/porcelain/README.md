# Porcelain

The interface kit for [Luft’s Adler apps](../../apps/native): windows, pages, controls, dialogs and menus. The [Porcelain guide](https://docs.luft.computer/build/porcelain/) covers when to use each part.

| Folder | Holds |
| --- | --- |
| `window` | The window frame, sidebar, scrolling and page transitions |
| `layout` | Sections, rows, tiles and page states |
| `controls` | Buttons, switches, dropdowns, sliders and icons |
| `input` | Text fields and search |
| `overlay` | Dialogs, menus and messages |
| `theme` | Colours, motion, text and the desktop’s appearance |
| `gallery` | An app that shows every part |

Run `bun run preview porcelain` in `apps/native` to open the gallery. Its menu switches between light and dark, square corners, high contrast and larger text. Add new parts to it.
