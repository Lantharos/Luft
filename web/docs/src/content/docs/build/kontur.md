---
title: Kontur
description: "The interface kit for Luft's apps on Adler: windows, rows, controls, dialogs and menus that look and behave the same everywhere."
---

Kontur is the interface kit for Luft's apps written with [Adler](/build/adler/). It decides sizes, spacing, colours, motion and keyboard behaviour, so an app only says what it wants to show. Import everything from `@luft/kontur`.

See every part, in light and dark, with square corners, high contrast or larger text:

```sh
cd apps/native
bun run preview kontur
```

## Windows

`Shell` is the window frame, with a `sidebar`, a `title`, `leading` and `actions` beside it, and an `overlay` for dialogs. Below a certain width the sidebar folds away behind a button. Leave out `sidebar` for a window with no navigation, and leave out `title` for a compact window that only needs a close button.

| Part | Use it for |
| --- | --- |
| `Sidebar`, `SidebarItem` | Search, the list of pages and an optional footer. `groupStart` leaves a gap above an item. |
| `HistoryButtons` | Back and forward, with Alt+Left, Alt+Right and the mouse's own buttons |
| `ToolbarButton` | Actions beside the window controls |
| `Scroll`, `PageBody` | A page that scrolls, with the standard margins. `fit` keeps a list in a dialog as short as its content. Page Up, Page Down, Home and End move it. Set `aside` on a panel beside it, so the keys stay with the page. |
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

- **Settings are rows.** `SwitchRow` and `SelectRow` cover most of them, and `SliderRow`, `StepperRow` and `FieldRow` the rest. `Row` takes any control as its child, and `ValueRow` shows something that can't be changed.
- **Links go somewhere, commands ask for more.** `LinkRow` has an arrow and opens a page or a dialog to look at. For a command such as **Add a device…**, give a `Row` an `onClick` and a label that ends in an ellipsis.
- **Tiles open pages or show pictures.** `NavTile` opens a page and says how things stand there. `OptionTile` is one of a few choices best shown as a picture.
- **Every page has the same three states.** `Empty` when there's nothing to list, `Loading` while it's on its way and `Failure` with a way to try again.
- **Choices that need explaining get a row each.** `Choices` is for picking one and `CheckRow` for picking any.

Leave out `detail` unless the label can't say enough on its own. When something goes wrong with a row, `problem` takes its place in red.

`SelectRow` shows two or three short choices side by side and longer lists as a dropdown. `OptionTile` takes `framed` for a picture with a background of its own, and `action` for a button beside its name.

## Lists

`List` shows any number of items and only builds the ones in sight, so a folder with 100,000 files opens as fast as one with ten.

```tsx
const selection = createSelection(files, (file) => file.uri);

<List
  label="Files"
  items={files}
  selection={selection}
  rowHeight={44}
  name={(file) => file.name}
  onOpen={open}
  menu={(chosen) => fileMenu(chosen)}
>
  {(file) => <FileRow file={file} />}
</List>
```

Clicking, Ctrl, Shift, dragging a rectangle, the arrow keys, Ctrl+A and typing a name all select, and a double click or Enter opens. The child only draws what's inside a row.

- `columns` turns it into a grid. It gets the width and returns how many columns fit.
- `sections` puts headings between items.
- `menu` returns what a right click offers for the selected items, or for the list itself when it gets none.
- `item` adds file drops, dragging out and middle clicks to a row.
- `main` gives the list the keyboard whenever nothing else is using it, which suits a window that is mostly one list.
- `location` takes the list back to the top when it changes, such as on opening another folder.

Pass `{ multiple: false }` to `createSelection` for a list where only one item can be selected. For a scrolling view of your own, `createScroller` and `Scrollbar` give it the same feel.

## Controls

| Part | Use it for |
| --- | --- |
| `Button` | Actions. A page or dialog has one `primary` button. `destructive` colours it red. `busy` shows a spinner in the button and `progress` fills it. |
| `IconButton` | An action with a well-known icon. Its label shows on hover. |
| `Segmented` | Two to four short choices that are always visible |
| `Select` | A longer list of choices |
| `Slider`, `Stepper` | A value in a range, by feel or by the number |
| `Checkbox` | Something to agree to in a dialog or form. In settings, use a row. |
| `TextField` | Text, with undo, a right-click menu and input methods. `secret` hides it and keeps it off the clipboard. |
| `PasswordField` | A password, with a button that shows it |
| `SearchField` | Narrowing down a list. The sidebar already has one. |
| `AppIcon`, `Avatar` | An app's artwork and someone's picture, with a stand-in when there is none |
| `Meter`, `Spinner` | How full something is, and work with no known end |

Pass signals and other accessors for anything that changes. Icons are [Mochi](https://github.com/Lantharos/Luft/tree/main/packages/symbols) names.

## Dialogs, menus and messages

`Dialog` comes in three widths: `small` for questions, `medium` for forms and `large` for lists. Open one from anywhere with `openDialog`, which animates it in and out:

```tsx
openDialog((close) => (
  <ConfirmDialog
    title="Delete 3 items?"
    action="Delete"
    onConfirm={() => remove(close)}
    onClose={close}
  />
));
```

| Dialog | Use it for |
| --- | --- |
| `ConfirmDialog` | A question before something that can't be undone. `problem` says why it didn't work. |
| `PromptDialog` | One line of text, such as a new name |
| `PickerDialog` | One of many choices, found by typing. `leading` adds a picture and `render` draws a choice its own way. |
| `ColorDialog` | Any colour |
| `DialogSurface` | A dialog with its own header, such as a file preview |

Escape closes the dialog on top, and Enter presses its primary button. A dialog can open another over itself. Put `autoFocus` on the first field, and name each field with `Labelled`.

`Menu` takes groups of items with a line between them. Items can have an icon, a shortcut, a tick or a submenu, and typing jumps to a name. `MenuButton` opens one from a button and `ContextMenu` opens one at the pointer. For anything that isn't a list of actions, use `MenuPopup`.

`Toast` is for something that just happened, usually with an action such as Undo. It waits while the pointer is over it.

Check `dialogOpen()` and `textFocused()` before handling an app shortcut.

## Keyboard

Tab moves through controls and shows a ring around the focused one. The sidebar, a segmented control and a stepper are each one stop, with the arrow keys moving inside. A dialog keeps Tab to itself and returns focus to where it was when it closes. Kontur's parts do this already. [Adler's focus props](/build/adler/#keyboard-focus) add it to a view of your own.

## Colours

`colors` follow the desktop's palette, light or dark style and high contrast while the window is open. Use `accent` with `accentText` on it, `raised` for groups, `control` for buttons and fields, `popup` for things that float, and `danger` or `warning` for text and icons. `dangerFill` goes behind white text.

## Sizes

An app can only use Kontur's text sizes and corners. Any other `text-` size or `rounded-` class fails the build.

| Text | Use it for |
| --- | --- |
| `text-page` | The page title |
| `text-title` | A dialog's title, or the name of the one thing a page is about |
| `text-label` | Section headings and row labels |
| `text-body` | Everything else |
| `text-caption` | Details under a label |

| Corners | Use it for |
| --- | --- |
| `rounded-dialog` | Dialogs |
| `rounded-group` | Groups, tiles and menus |
| `rounded-row` | Rows inside them, and anything selected |
| `rounded-small` | Icon plates and thumbnails |
| `rounded-full` | Buttons, fields and other controls |

Drawings of something else, such as a small picture of the desktop, set their own `radius` and `fontSize` in `style`. Text size and square corners follow the desktop, and square corners apply to every radius an app sets.

## Text

`t` formats a Fluent message from the app or from Kontur. Use `language` for text and `formats` for dates and numbers. `percent(0.75)` and `percentPoints(75)` both give 75%, and `bytes` formats a size.
