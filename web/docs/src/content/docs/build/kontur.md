---
title: Kontur
description: "An interface kit for apps written with Adler: windows, rows, controls, dialogs and menus that look and behave the same everywhere."
---

Kontur is an interface kit for apps written with [Adler](/build/adler/), and the one Luft's own apps use. It decides sizes, spacing, colours, motion and keyboard behaviour, so an app only says what it wants to show. On Luft it takes the person's colours and corners, and on other desktops it brings its own.

## Add it to an app

```sh
bun add github:Lantharos/Kontur
cargo add kontur --git https://github.com/Lantharos/Kontur
```

Its plugin for `adler.config.ts` brings the colours, text sizes, messages and icons into the build:

```ts
import { defineConfig } from "@lantharos/adler/config";
import { kontur } from "@lantharos/kontur/plugin";

export default defineConfig({ plugins: [kontur()] });
```

The one for `src/main.rs` follows the desktop's palette and corners:

```rust
fn main() -> adler::Result {
    adler::app!().plugin(kontur::plugin).run()
}
```

Everything else comes from `@lantharos/kontur`:

```tsx
import { render } from "@lantharos/adler";
import { Button, Empty, notify, Page, Shell } from "@lantharos/kontur";

const Main = () => (
  <Shell title="Hello">
    <Page>
      <Empty icon="sun" title="A new app" action={<Button label="Say hello" onClick={() => notify("Hello!")} />} />
    </Page>
  </Shell>
);

render(Main);
```

The gallery shows every part in light and dark, with square corners, high contrast, larger text or in another language, and a button beside each example copies its code. Run it in a checkout of [Kontur](https://github.com/Lantharos/Kontur), which needs Adler, Kestrel and Sabine next to it:

```sh
bun install && cargo run
```

## How parts take values

The same few names mean the same thing everywhere:

- **`value` and `onChange`** are for what a person changes, and `checked` takes the place of `value` where it's on or off. Pass the signal itself, as in `value={name} onChange={rename}`.
- **Everything else that can change** is a value or a function that returns one: `disabled`, `busy`, `selected`, `detail`, `problem` and titles.
- **`label`** names a control, also for people who can't see it. **`title`** is a heading, **`detail`** a second line and **`hint`** shows under the pointer.
- **`leading` and `trailing`** are what stands at the two ends of something.
- **Callbacks start with `on`.** In a dialog, `onConfirm` goes ahead and `onClose` takes it away.

## Windows

`Shell` is the window of most apps, with a `sidebar`, a `title`, and `leading` and `actions` beside it. Dialogs, messages and errors nobody handled show up over it on their own. Below a certain width the sidebar folds away behind a button. Leave out `sidebar` for a window with no navigation, and leave out `title` for a compact window that only needs a close button.

| Part | Use it for |
| --- | --- |
| `Sidebar`, `SidebarItem` | The places an app has, with an optional `search` that Ctrl+F goes to and a `footer` that stays put. `groupStart` leaves a gap above an item. |
| `PageTitle` | The `title` of a shell with several pages, which comes in again when it changes |
| `HistoryButtons` | Back and forward, with Alt+Left, Alt+Right and the mouse's own buttons |
| `ToolbarButton` | Actions beside the window controls |
| `Page` | A page that scrolls, with the standard margins |
| `Scroll` | Anything else that scrolls. `fit` keeps a list in a dialog as short as its content. Page Up, Page Down, Home and End move it. Set `aside` on a panel beside it, so the keys stay with the page, and `start` for a page someone comes back to, so it opens where they left it. |
| `PageTransition` | A pane that moves when its `page` or `view` changes and stays still when its data does. With a `depth` it knows the way back. |
| `SidePanel` | An inspector at the end of the window |
| `WindowDragRegion` | Empty space that moves the window, and maximizes it on a double click. Put it behind controls as a sibling. |
| `NavItem` | A place in a list of them outside a sidebar |
| `WindowFrame`, `Panel`, `WindowControls` | A window laid out its own way: its glass, the solid surface on it, and the buttons that close it |

For an address field, pass the same symbol to the field's `id` and the shell's `locationBar`. The field gets the toolbar to itself while it's being edited, and its own row in a narrow window.

## Pages

A page is a `Sections` with a `Section` for each topic. Settings are tiles, laid out by `Tiles` or `Spread`:

```tsx
<Sections>
  <Spread>
    <PictureTile label="Look" value={look} options={looks} onChange={setLook} picture={drawLook} />
    <SliderTile big label="Text size" value={size} onChange={setSize} format={percent} />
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
- **Colour a tile after its icon.** `oklchOf` takes a colour apart into lightness, chroma and hue, and `rgbOf` and `toHex` put a calmer one together.
- **Rows are for lists and forms.** Put paired devices, installed apps and the fields of a dialog in a `Group` of `Row`, `LinkRow`, `SwitchRow`, `SelectRow`, `FieldRow` or `ValueRow`.
- **Commands ask for more with an ellipsis.** That's how **Add a device…** differs from a link to a page.
- **Every page has the same three states.** `Empty` when there's nothing to list, `Loading` while it's on its way and `Failure` with a way to try again. Give `Failure` an `onRetry`, and the system's own message as its `reason`, which goes behind a **Details** button.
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
| `Slider`, `Stepper` | A value in a range, by feel or by the number. A slider's `onSettle` runs once it's let go. |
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

## Icons

Icons are [Mochi](https://github.com/Lantharos/Kontur/tree/main/icons) names, such as `<Icon name="folder" />` or the `icon` of a button. The gallery lists them, and a click copies a name.

The build finds the names written out in an app and takes only those drawings along. A name that doesn't exist stops it, with the line it's on and names that come close. Type a prop or a record that holds a name as `IconName`. If an app puts names together while it runs, list them:

```ts
kontur({ icons: ["battery-level-10", "battery-level-20"] })
```

`systemIcon` is for a name that only the system knows, such as the icon of a file's type.

## Dialogs, menus and messages

`Dialog` comes in three widths: `small` for questions, `medium` for forms and `large` for lists. Open one from anywhere with `openDialog`, which animates it in and out:

```tsx
openDialog((close) => (
  <ConfirmDialog
    title="Delete 3 items?"
    confirm="Delete"
    onConfirm={() => remove(close)}
    onClose={close}
  />
));
```

| Dialog | Use it for |
| --- | --- |
| `ConfirmDialog` | A question before something that can't be undone. `problem` says why it didn't work. When `onConfirm` returns a promise, the question stays with its button spinning until that's done. |
| `showMessage` | Something that went wrong, opened with a title and a sentence |
| `PromptDialog` | One line of text, such as a new name. `onConfirm` can return a promise here too. |
| `PickerDialog` | One of many choices, found by typing. `leading` adds a picture, `render` draws a choice its own way, and `keepOpen` leaves it there for another one. |
| `ColorDialog` | Any colour |
| `DialogSurface` | A dialog with its own header, such as a file preview |

Escape closes the dialog on top, and Enter presses its primary button. For a window that asks one thing, such as an installer, wrap its page in `confirmsWithEnter` and Enter works there too. A dialog can open another over itself. Put `autoFocus` on the first field, and name each field with `Labelled`.

`Menu` takes groups of items with a line between them. Items can have an `icon`, a shortcut as their `trailing`, a tick when they're `checked`, or a `submenu`, and typing jumps to a name. Leave one out with a condition, as in `canPaste && { label: "Paste", onClick: paste }`. A `submenu` that returns `null` shows a spinner until its items are there. `MenuButton` opens one from a button, and `createContextMenu` opens one where a view was right-clicked. For anything that isn't a list of actions, use `MenuPopup`.

`notify` says something in passing at the bottom of the window, from anywhere, and `notifyError` says why something didn't work:

```tsx
notify("Folder added");
notify({ title: "Moved to Trash", icon: "trash-2", actions: [{ label: "Undo", onClick: restore }] });
```

The message waits while the pointer is over it. An error that nothing in the app caught, such as a command that failed, shows up the same way.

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

## Messages and formats

`t` formats a [Fluent](https://projectfluent.org) message from the app's `locales` folder, in the language in use:

```tsx
<Button label={t("notes-add")} onClick={add} />
<view>{() => t("notes-count", { count: notes().length })}</view>
```

Only ids that exist compile, with exactly the values they take. `t("notes-add.tooltip")` gives an attribute of a message, and `MessageId` is the type for a prop that holds an id.

| Function | Gives |
| --- | --- |
| `percent(0.75)`, `percentPoints(75)` | 75% |
| `bytes(1_480_000_000)` | 1.5 GB |
| `duration(5400)` | 1h 30m |
| `ago(seconds)` | 2 hours ago, from a time in seconds since 1970 |

For a format of your own, `localized` makes it once for each language, when it's first used:

```ts
const weekday = localized((formats) => new Intl.DateTimeFormat(formats, { weekday: "long" }));

weekday().format(date);
```

`formats()` is how the person writes dates and numbers, and `language()` what the texts are in. An app can change language while it runs, so call all of these inside components and functions rather than once at the top of a file.
