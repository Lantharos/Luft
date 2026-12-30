---
title: Porcelain
description: "The interface kit for Luft's apps on Adler: windows, rows, controls, dialogs and menus that look and behave the same everywhere."
---

Porcelain is the interface kit for Luft's apps written with [Adler](/build/adler/). It decides sizes, spacing, colours, motion and keyboard behaviour, so an app only says what it wants to show. Import everything from `@luft/porcelain`.

See every part, in light and dark, with square corners, high contrast or larger text:

```sh
cd apps/native
bun run preview porcelain
```

## Windows

`Shell` is the window frame, with a `sidebar`, a `title`, `leading` and `actions` beside it, and an `overlay` for dialogs. Below a certain width the sidebar folds away behind a button. Leave out `sidebar` for a window with no navigation, and leave out `title` for a compact window that only needs a close button.

| Part | Use it for |
| --- | --- |
| `Sidebar`, `SidebarItem` | Search, the list of pages and an optional footer. `groupStart` leaves a gap above an item. |
| `HistoryButtons` | Back and forward, with Alt+Left, Alt+Right and the mouse's own buttons |
| `ToolbarButton` | Actions beside the window controls |
| `Scroll`, `PageBody` | A page that scrolls, with the standard margins |
| `PageTransition` | A pane that moves when its `location` or `view` changes and stays still when its data does |
| `SidePanel` | An inspector at the end of the window |
| `WindowDragRegion` | Empty space that moves the window. Put it behind controls as a sibling. |

For an address field, pass the same symbol to the field's `id` and the shell's `locationBar`. The field gets the toolbar to itself while it's being edited, and its own row in a narrow window.

## Pages

A page is a `Sections` with a `Section` for each topic. Rows go in a `Group`:

```tsx
<Sections>
  <Section title="Sound">
    <Group>
      <SwitchRow icon="audio-volume-high" label="Startup sound" checked={startup} onChange={setStartup} />
      <LinkRow icon="audio-speakers" label="Output" value={device()} onClick={openOutput} />
    </Group>
  </Section>
</Sections>
```

- **Settings are rows.** `SwitchRow` and `SelectRow` cover most of them. `Row` takes any control as its child, and `ValueRow` shows something that can't be changed.
- **Tiles open pages or show pictures.** `NavTile` opens a page and says how things stand there. `OptionTile` is one of a few choices best shown as a picture.
- **Every page has the same three states.** `Empty` when there's nothing to list, `Loading` while it's on its way and `Failure` with a way to try again.

Leave out `detail` unless the label can't say enough on its own.

## Controls

| Part | Use it for |
| --- | --- |
| `Button` | Actions. A page or dialog has one `primary` button. `destructive` colours it red. `busy` shows a spinner in the button and `progress` fills it. |
| `IconButton` | An action with a well-known icon. Its label shows on hover. |
| `Segmented` | Two to four short choices that are always visible |
| `Select` | A longer list of choices |
| `Slider`, `Stepper` | A value in a range, by feel or by the number |
| `TextField` | Text. `secret` hides passwords and keeps them off the clipboard. |
| `Meter`, `Spinner` | How full something is, and work with no known end |

Pass signals and other accessors for anything that changes. Icons are [Mochi](https://github.com/Lantharos/Luft/tree/main/packages/symbols) names.

## Dialogs, menus and messages

`Dialog` comes in three widths: `small` for questions, `medium` for forms and `large` for lists. Put one in a `DialogLayer` so it can animate out. Escape closes the dialog on top, and Enter presses its primary button. A dialog can open another over itself. `DialogSurface` is a dialog with its own header, such as a file preview.

`Menu` takes groups of items with a line between them. Items can have an icon, a shortcut, a tick or a submenu, and typing jumps to a name. `MenuButton` opens one from a button and `ContextMenu` opens one at the pointer. For anything that isn't a list of actions, use `MenuPopup`.

`Toast` is for something that just happened, usually with an action such as Undo. It waits while the pointer is over it.

Check `dialogOpen()` and `textFocused()` before handling an app shortcut.

## Keyboard

Tab moves through controls and shows a ring around the focused one. The sidebar, a segmented control and a stepper are each one stop, with the arrow keys moving inside. A dialog keeps Tab to itself and returns focus to where it was when it closes. Porcelain's parts do this already. [Adler's focus props](/build/adler/#keyboard-focus) add it to a view of your own.

## Colours

`colors` follow the desktop's palette, light or dark style and high contrast while the window is open. Use `accent` with `accentText` on it, `raised` for groups, `control` for buttons and fields, `popup` for things that float, and `danger` or `warning` for text and icons. `dangerFill` goes behind white text.

Text size and square corners follow the desktop as well. Square corners apply to every radius an app sets.

## Text

`t` formats a Fluent message from the app or from Porcelain. Use `language` for text and `formats` for dates and numbers. `percent(0.75)` and `percentPoints(75)` both give 75%, and `bytes` formats a size.
