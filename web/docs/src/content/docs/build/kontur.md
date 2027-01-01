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
| `Scroll`, `PageBody` | A page that scrolls, with the standard margins. `fit` keeps a list in a dialog as short as its content. Page Up, Page Down, Home and End move it. Set `aside` on a panel beside it, so the keys stay with the page, and `start` for a page someone comes back to, so it opens where they left it. |
| `PageTransition` | A pane that moves when its `location` or `view` changes and stays still when its data does |
| `SidePanel` | An inspector at the end of the window |
| `WindowDragRegion` | Empty space that moves the window, and maximizes it on a double click. Put it behind controls as a sibling. |

For an address field, pass the same symbol to the field's `id` and the shell's `locationBar`. The field gets the toolbar to itself while it's being edited, and its own row in a narrow window.

## Pages

A page is a `Sections` with a `Section` for each topic. Settings are tiles, laid out by `Tiles` or `Spread`:

```tsx
<Sections>
  <Spread>
    <PictureTile label="Look" current={look} options={looks} choose={setLook} picture={drawLook} />
    <SliderTile big label="Text size" current={size} apply={setSize} format={percent} />
    <ToggleTile icon="eye" label="High contrast" checked={contrast} onChange={setContrast} />
  </Spread>
  <Section title="Sound">
    <Tiles>
      <NavTile icon="speaker" label="Output" value={device()} onClick={openOutput} />
      <ToggleTile icon="volume-2" label="Startup sound" checked={startup} onChange={setStartup} />
    </Tiles>
  </Section>
</Sections>
```

| Tile | Use it for |
| --- | --- |
| `NavTile` | Opening a page, with how things stand there as its `value`. Without `onClick` it only shows something. A `hint` shows under the pointer, for what's good to know but not needed. |
| `ToggleTile` | Turning one thing on or off. `extra` is a control that only matters while it's on, `action` a button that's always there. |
| `SelectTile` | One of several choices, by name |
| `PictureTile` | Two to six choices told apart by an icon or a small drawing |
| `OptionTile` | A few choices that each need a larger picture. `framed` suits one with a background of its own. |
| `SliderTile` | An amount to set by feel. `big` shows the number large. |
| `FigureTile` | A number worth reading at a glance, such as how much space is free |

- **Give every page a shape.** Start with the piece that matters most, drawn or shown large, and put smaller tiles around it. `Spread` puts one big piece beside a stack of small ones, and `Tiles` lines equal ones up in columns. `fill` widens a short row to reach the edge.
- **A round icon can be switched, a square one opens something.** The tiles do this on their own, so pick the tile and the icon follows.
- **Draw what a setting does.** `NavTile`, `ToggleTile` and `SelectTile` take a `picture`. Give round things in a drawing the `round` style, so they stay round with square corners on.
- **Hang controls from what they change.** When one of several pieces is picked, such as a partition or a key, `Attached` grows its controls out of it. `beside` works out where they go, and `picked` is the colour for the piece.
- **Show pictures in a `Strip`.** Large ones, such as screenshots, sit side by side and move with a sideways scroll, the keyboard or the arrows that show on hover. Set `bleed` to the page's margin to let them run to the window's edge.
- **Colour a tile after its icon.** `washOf` turns a hue into a calm background with its hover and pressed colours, for light and dark. `deepOf` makes a dark one from a brand colour, for white text.
- **Rows are for lists and forms.** Put paired devices, installed apps and the fields of a dialog in a `Group` of `Row`, `LinkRow`, `SwitchRow`, `SelectRow`, `FieldRow` or `ValueRow`.
- **Commands ask for more with an ellipsis.** That's how **Add a device…** differs from a link to a page.
- **Every page has the same three states.** `Empty` when there's nothing to list, `Loading` while it's on its way and `Failure` with a way to try again. Give `Failure` the system's own message as its `reason`, and it goes behind a **Details** button.
- **Choices that need explaining get a row each.** `Choices` is for picking one and `CheckRow` for picking any.

Leave out `detail` unless the label can't say enough on its own. When something goes wrong with a row, `problem` takes its place in red.

`SelectRow` shows two or three short choices side by side and longer lists as a dropdown.

## Text

Wrap content people may want to copy, such as a log or release notes, in `Selectable`. It brings the I-beam, Ctrl+C and a menu. Labels, headings and buttons stay outside it. `RichText` is a paragraph with links, code and emphasis:

```tsx
<Selectable>
  <RichText parts={[{ text: "Read " }, { text: "how it works", href: page }, { text: "." }]} />
</Selectable>
```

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
- `wall` shows pictures in their own shapes, in rows that reach both edges. It gets the height of a row and the shape of each picture, and leaves the rest in columns.
- `sections` puts headings between items, and `lead` puts anything else above them.
- `menu` returns what a right click offers for the selected items, or for the list itself when it gets none.
- `item` adds file drops, dragging out and middle clicks to a row, and `faded` dims the ones on their way out.
- `main` gives the list the keyboard whenever nothing else is using it, which suits a window that is mostly one list.
- `empty` draws what stands in the list's place when nothing is in it.
- `onType` takes what's typed instead of jumping to a name, such as to start a search with it.
- `location` takes the list back to the top when it changes, such as on opening another folder.

Pass `{ multiple: false }` to `createSelection` for a list where only one item can be selected. For a scrolling view of your own, `createScroller` and `Scrollbar` give it the same feel. Add `sideways` to the scrollbar when the view moves that way.

## Controls

| Part | Use it for |
| --- | --- |
| `Button` | Actions. A page or dialog has one `primary` button. `destructive` colours it red. `busy` shows a spinner in the button and `progress` fills it. |
| `IconButton` | An action with a well-known icon. Its label shows on hover. |
| `Segmented` | Two to four short choices that are always visible. With `icons` there can be more, and each name shows on hover. |
| `Select` | A longer list of choices, with a search field once there are more than twelve. `terms` adds words that find a choice, and `trailing` draws something at the end of its row there. |
| `Slider`, `Stepper` | A value in a range, by feel or by the number. A slider's `settled` runs once it's let go. |
| `Checkbox` | Something to agree to in a dialog or form. In settings, use a `ToggleTile`. |
| `TextField` | Text, with undo, a right-click menu and input methods. `secret` hides it and keeps it off the clipboard. |
| `PasswordField` | A password, with a button that shows it |
| `createNewPassword` | Choosing a password: two fields that must match and a strength meter. `ready` says when it can be used. |
| `KeepKey` | Buttons to save, print or copy a recovery key |
| `SearchField` | Narrowing down a list. The sidebar already has one. |
| `AppIcon`, `Avatar` | An app's artwork and someone's picture, with a stand-in when there is none |
| `SecurityKeyTile` | A drawing of a security key that says to plug it in or touch it |
| `Graph` | Lines through values that keep arriving, such as network traffic. `ceilingOf` and `peakOf` pick a round number for its top. |
| `Meter`, `Ring`, `Spinner` | How full something is, progress around an icon, and work with no known end |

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
| `ConfirmDialog` | A question before something that can't be undone. `problem` says why it didn't work. When `onConfirm` returns a promise, the question stays with its button spinning until that's done. |
| `showMessage` | Something that went wrong, opened with a title and a sentence |
| `PromptDialog` | One line of text, such as a new name. `onSubmit` can return a promise, as `onConfirm` can. |
| `PickerDialog` | One of many choices, found by typing. `leading` adds a picture and `render` draws a choice its own way. |
| `ColorDialog` | Any colour |
| `DialogSurface` | A dialog with its own header, such as a file preview |

Escape closes the dialog on top, and Enter presses its primary button. For a window that asks one thing, such as an installer, wrap its page in `confirmsWithEnter` and Enter works there too. A dialog can open another over itself. Put `autoFocus` on the first field, and name each field with `Labelled`.

`Menu` takes groups of items with a line between them. Items can have an icon, a shortcut, a tick or a submenu, and typing jumps to a name. A `submenu` that returns `null` shows a spinner until its items are there. `MenuButton` opens one from a button, and `createContextMenu` opens one where a view was right-clicked. For anything that isn't a list of actions, use `MenuPopup`.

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

`t` formats a Fluent message from the app or from Kontur. Use `language` for text and `formats` for dates and numbers. `percent(0.75)` and `percentPoints(75)` both give 75%, `bytes` formats a size, and `ago` says how long ago a time in seconds was.
