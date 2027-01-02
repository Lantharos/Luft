---
title: Building with Adler
description: "Write native shells and apps with Adler in TSX: nodes, styles and motion, input, windows and layer surfaces, and what shells can ask the compositor."
---

[Adler](https://github.com/Lantharos/Adler) is a framework for native desktop shells and apps. Interfaces are written in TSX with signals, laid out with flexbox and grid, drawn on the GPU with Vulkan, and run as ordinary Wayland clients. Luft's shell, Roof, is built with it, and so are Settings, Rover, Schelf, Terminal, Barometer, Disks, Draft, Keyboards, Magpie, Terrarium and Install Luft.

Apps need a Vulkan 1.4 driver and a compositor with `linux-dmabuf` 4 and `linux-drm-syncobj`, since Adler hands its frames over as dmabufs with explicit sync.

Start one with [the adler command](/build/adler/command-line/), which makes it, shows changes while you work and [packs it](/build/adler/packaging/) for people to install:

```sh
cargo install --git https://github.com/Lantharos/Adler adler-cli
adler new notes
cd notes
adler dev
```

File dialogs, notifications, saved settings, a tray icon and global shortcuts are on [Use the desktop](/build/adler/desktop/). [Edit text](/build/adler/editing/) is about documents and editors.

Interfaces import from `@lantharos/adler`. They're bundled and compiled for V8 while the app is built, so none of that is left to do when it starts.

## Nodes and styles

Static `class` names and `tw("…")` calls are compiled from Tailwind at build time, so a `class` is a string written out on one line. For one that changes, return `tw("…")` calls from `style`. A node can have both a `class` and a `style`, and the style wins where they overlap.

`tailwind: { colors, text, radii }` in `adler.config.ts` names an app's own colours, text sizes and corner radii. With `text` or `radii` set, classes can't use any other size or radius, and the build fails on one that isn't in the list.

| Node or option | What it does |
| --- | --- |
| `<ink>` | Draws strokes on a surface. A pen tool takes a colour, width and optional pressure sensitivity. `onDrawn` receives the stroke ID and samples with position and pressure. See the Pen page in Settings. |
| `<image>` | Shows PNG, JPEG, WebP and SVG files. `tint`, or a `tint-` class that hover variants can change, recolours symbolic icons. `pixelated` keeps pixel art sharp when it's shown larger than it was drawn, and `mirrored` swaps left and right. An app icon from the icon theme with a wide empty margin is cropped to match the size of the others. Icons in the Clear style bend Rina glass like a `lens`. |
| `<graph>` | Draws smooth lines through evenly spaced values. `view` returns the `lines` with their colours, how many `points` there's room for, the `most` at the top and the `count` of values so far. As the count grows, the lines slide along. A `null` value leaves a gap. |
| `glass` | Blurs what is behind the node where the compositor offers it. |
| `lens` | Bends Rina glass along the node's own edge, like a control set into the glass. |
| `truncate` | Keeps text on one line and ends it with an ellipsis. |
| `truncate-middle` | Shortens text in the middle so both ends stay visible. Use it for filenames. |
| `tracking-[…em]` | Spaces letters. |
| `tabular-nums` | Gives digits equal widths. |
| `font-emoji` | Sets text in the emoji font. Emoji come in colour, from bitmap and COLR fonts. |
| `font-mono` | Sets text in the monospace font, without ligatures. |
| `overflow-hidden` | Clips children to the node, rounded corners included. |
| `scrollFade: [top, bottom]` | On a clipped view, fades its contents over the given distances in logical pixels. Set either distance to zero when that edge has no more content. |
| `backgroundFade: "bottom"` | Fades the node's background from clear to its full colour toward one edge: `top`, `right`, `bottom` or `left`. A node with a fading background draws no border. |
| `boxShadow` | Draws a soft shadow under the node, from `x`, `y`, `blur`, `spread` and `color`, following its rounded corners. |
| `<For>` | Keeps a node for each item of a list by key, so only items that come and go are built or removed. |

For changing pictures such as video frames, use `<image src="frame:camera" fit="contain" />`. Return a `Frame` named `camera` from `Feed::frames` when your feed wakes. The image stays in Rust and Adler updates the nodes bound to that name. Send `None` to clear the image when playback ends. Keep only the latest frame if the producer gets ahead of the display.

To show text in a font that isn't installed, hand it over under a name with `app.font(name, Some(Font::new(data)))`. `Font::axis` sets an axis of a variable font. Use that name as the `fontFamily`. Text using it is laid out again when the font changes, and `None` takes the font away.

`measureText(text, style)` returns the text size and ink bounds. Set a numeric `maxWidth` in the style to measure wrapped text.

Theme colours can come in a light and a dark tone. `setScheme` picks which one shows, and every node using such a colour follows it. `lightContrast` and `darkContrast` beside them are the tones for high contrast, which `setHighContrast` turns on. Borders written with an opacity, like `border-ink/10`, become at least 60% opaque there. `setTextScale` makes all text larger or smaller, `measureText` included.

## Motion

Read `motion()` to choose an effect. Use spatial movement for `"full"`, a fade for `"reduced"` and an immediate change for `"off"`.

Nodes move on springs:

- **Variants:** `hover:`, `active:`, `group-hover:` and `group-active:` animate translation, scale, rotation and opacity, and fade background and border colours.
- **Settling:** `ease-` picks how a node settles: snappy, a gentle arrival, a smooth glide without overshoot, or following a finger without lag. Use `settle: "follow"` for rows positioned by a scroll offset. Their positions track the offset directly, even during hover and press feedback. For a spring, `settleDuration` sets its duration in milliseconds.
- **Entrances:** `starting:` sets where a node comes in from. Change the numeric `transitionKey` in a style to replay the entrance while keeping the node and its children mounted.
- **Presses:** `squeeze` presses a node in by whole pixels. A quick tap still shows the pressed style, even if the pointer button goes down and up between frames.
- **Shared layout:** nodes sharing a `layoutId` slide from one place to the next.

A themed colour names a `role` in the light and dark palettes supplied to `setPalette`. Pass one directly to a style so Adler can update the node while it’s on screen. `setSquareCorners(true)` draws every radius square, except on nodes with `round: true`, such as a drawing of something round.

Luft’s apps use [Kontur](/build/kontur/), which builds windows, controls, dialogs and menus from these nodes.

## Accessibility

Adler exposes the main window’s AccessKit tree to Linux assistive technology through AT-SPI. Tandem reads the same roles, names, states and bounds through its window permission system. Text becomes a label and a view with `onClick` becomes a button named from its contents.

Give icon buttons a name and describe controls whose role or state can’t be inferred from text.

```tsx
<view
  accessibility={() => ({ role: "switch", label: "Sound", checked: sound() })}
  onClick={() => setSound(!sound())}
>
  Sound
</view>
```

Use `hidden: true` for decorative subtrees. Set `disabled` when a control is unavailable and guard the app’s input handler as well. Accessible activation invokes the click handler. `value` reads out what a slider, field or meter holds. With [keyboard focus](#keyboard-focus) on, screen readers follow the focused control.

## Input

| Prop or call | What it gets or does |
| --- | --- |
| `onClick` | Clicks on the node or anything in it that has no `onClick` or `onDrag` of its own |
| `onMiddleClick` | Middle button clicks. Without it, a middle click [scrolls](#scrolling-with-the-middle-button). |
| `onDrag` | Drags, with their release velocity |
| `onScroll` | Scroll distance in logical pixels, down first and right second. A wheel step moves 120 pixels. High-resolution wheels send fractions of a step, and touchpads use their continuous distance. |
| `smoothScroll` | With `onScroll`, spread wheel motion across frames. Touchpad input stays direct. Reduced motion applies the full distance immediately. |
| `sideways` | With `onScroll`, take only sideways scrolling, from a touchpad, a tilting wheel, or a wheel turned with Shift held. Scrolling down goes to whatever holds the view, so a row of pictures doesn't trap the page. A list inside it scrolls down as usual, and still moves the view around it sideways. |
| `onMenu` | Right-clicks, and touching and holding |
| `onHover` | Hover |
| `onMove` | Pointer movement |
| `onLayout` | The size the node is laid out at, before it is drawn |
| `onVisibility` | Receives a boolean when the view first renders and when it enters or leaves the visible area of its scroll container. Overlapping windows do not affect it. |
| `onFiles` | Receive files with `drop(uris, x, y, internal)`. The last argument is true for a drag from this window. |
| `givesFiles` | Lets the node be dragged out to other apps as files, with its icon under the pointer |
| `placed` | Includes the view in what `places()` returns |
| `places()` | The `placed` views of the surface a key was pressed on, with each one's node, position and size, for moving focus with the arrow keys. Views that are faded out aren't in it |
| `holds(ancestor, node)` | Whether a node is inside another |
| `cursor(shape)` | Use `text` for the I-beam over editable text, `crosshair` for precise pointing, `hidden` to hide the pointer and `default` to restore the arrow |
| `refreshHover()` | Looks again at what is under a resting pointer once the next frame is drawn. Call it when something new appears where the pointer may be, since hover otherwise only follows movement and scrolling |
| `onModifiers` | Which modifier keys are held while the app has the keyboard |
| `onKey` | Keys pressed while the app has the keyboard. Mouse Back and Forward buttons send `XF86Back` and `XF86Forward`. `repeat` is set on the ones a held key sends. Return `true` to keep Tab from moving the focus. |
| `onKey` on a `<sheet>` or `<layer>` | Keys pressed while that surface has the keyboard |

A finger on a touchscreen clicks and drags like the pointer. Holding it still for half a second runs `onMenu` instead of `onClick`, unless a view with `onDrag`, such as a slider, is closer to the finger than the one with `onMenu`. Moving on from there closes the menu and drags.

### Scrolling with the middle button

A middle click on anything with more to show than fits starts scrolling, and so does holding the button and moving away. It goes faster the further the pointer is from where it started, and rests close to it. The next click, key or turn of the wheel ends it. Every view with `onScroll` and every `<textEditor>` has this, and `onScroll` hears the distance like it does from a touchpad.

Adler looks at what reaches past the view that clips it to see whether there is more, so a list that fits leaves the click to the page around it. A list that only builds the rows in sight should set `scrollFade`, which says there is more at an edge as long as it isn't zero.

### Keyboard focus

Call `keyboardFocus(color)` once to let Tab move through the window, with a ring of that colour around the focused control. Views with `onClick` and a control’s role join in, in the order they appear. Enter and Space press the focused one.

| Prop or call | What it does |
| --- | --- |
| `focusable` | Adds a view to the Tab order or leaves it out |
| `focusGroup` | Makes everything inside one stop, with the arrow keys moving between them |
| `focusScope` | Keeps Tab inside while the view is shown, and returns the focus when it goes |
| `focusRing` | On a view inside a control, draws the ring there instead. Pass a function when that view changes, as in a list. `false` on the control leaves it without a ring of its own. |
| `typing` | For text fields, leaves Enter, Space and the arrow keys to the view |
| `onFocusKey` | Keys pressed while the view has the focus. Return `true` for the ones it used. |
| `onFocus` | Whether the view has the focus |
| `onReveal` | On a scroll container, the top and bottom of a focused view that should scroll into sight |
| `focusNode(node, ring)`, `blurNode(node)` | Move the focus from code |

A popup is one stop as well, so the arrow keys move through it from the start. The ring shows while someone uses the keyboard and hides when they click.

Place a draggable title bar background behind its buttons as a sibling. A drag handler on their parent receives presses on the buttons too.

Use `onDrag.cancel` to discard a preview when another surface takes the pointer before release. If you omit `cancel`, Adler calls `end` with zero velocity when the drag is interrupted.

### Text input

`textInput(caret, edited, onCompose, onSelect)` lets input methods type into the field that has the keyboard, for languages such as Japanese and Chinese, and for dead keys and emoji pickers. Call it in an effect while the field is focused, and it stops when the effect does.

- `caret` is the view that marks the caret. The input method’s window follows it, so hide a blinking caret inside this view rather than the view itself.
- `edited` returns the field’s `text`, `caret` and `anchor`. Set `secret` for passwords, which input methods don’t get to see.
- `onCompose` gets what to do, in order: remove `before` and `after` around the caret, insert `commit`, then show `preedit` underlined at the caret until the next call replaces it. `marked` is the selected part of `preedit`, or `null` to hide the caret.
- `onSelect` is optional and gets an `anchor` and a `caret` when a screen reader moves the caret or selects something in the field.

Screen readers read the field’s text and caret from what `edited` returns, if the view around the caret has the role `textbox`. Luft apps get all of this from Kontur’s `TextField`. For several lines or a whole document, use [`<textEditor>`](/build/adler/editing/).

### Selecting text

Set `selectable` to a color on a view to let people select the text inside it, across paragraphs. A double click takes a word and a triple click the whole paragraph. `selectedText()` is what's selected in the window, and `selectAll(node)` takes everything in a view.

Give a view `spans` for a text that changes its look along the way, with a `weight`, `color`, `mono` or `italic` for each piece. `onClick` gets the span that was clicked and `onSpanHover` the one the pointer is on, which is how you build a link.

### Clipboard

Use `copyText(text)` to copy a selection. Pass a callback to `pasteText` to receive UTF-8 text from the Wayland clipboard. The transfer is asynchronous, so check that the same field still has focus before inserting the result.

`copyFiles(uris, cut)` offers a URI list and the file manager’s copy or cut instruction. Use `canPasteFiles()` to enable Paste when the current selection offers files. In `pasteFiles((uris, cut) => …)`, the destination app handles the transfer. A plain URI list requests a copy.

## Windows and surfaces

Adler limits a window’s initial size to the available width and height reported by the compositor. An explicit size from the compositor takes precedence.

Use `requestClose()` for the close button. It follows the same path as a compositor close request. If the window needs to confirm an unfinished operation, register an `onCloseRequest` handler and call `quit()` when the user confirms.

For a restorable window, set `Role::Toplevel`’s `tag` to `Some(key)` with a unique 32-digit hexadecimal key. Keep the window’s contents under that key until the user closes it. When Kestrel reopens interrupted windows, the launcher passes their keys in `SABINE_RESTORE_WINDOWS`, separated by spaces. Reuse the matching tag so the compositor can restore the window’s placement. Use `tag: None` for a window without saved state.

For a launch forwarded to an existing window, return `Some(Activation::Token(token))` from `Feed::take_activation` once. Without a launch token, return `Some(Activation::Request)` to let the compositor decide whether to focus the window based on its last input.

When the compositor supports xdg-foreign, `Window::portal_parent()` returns the identifier to give a desktop portal. Adler passes it to `Feed::portal_parent` whenever it changes, and it's empty while the window is hidden.

For a modal window opened on behalf of another app, use `Role::Dialog` with the Wayland parent identifier from the portal. The compositor places the dialog over its parent and handles modality.

To fit a window to what it shows, call `openWindowAfter(ready)` while the app starts, and `resizeWindow(width, height)` once the size is known. The window opens when the promise settles, after 600 milliseconds at the latest. A maximized or tiled window keeps its size, and none gets larger than the screen has room for.

An app can be one of three things:

- **A window.** Use `windowAction("move")` when a title bar drag starts. The compositor handles the drag. The window buttons can call `windowAction("minimize")`, `windowAction("toggle-maximize")` and `quit()`. These actions work without listing other windows. `windowFocused()` tells whether the app has the keyboard, so it can catch up on what changed while you were elsewhere. `windowShown()` turns false while the window can't be seen, such as when it's minimized or on another workspace, so the app can stop measuring or animating. `setFullscreen` fills the screen and `windowFullscreen()` tells when it does. `keepAbove` keeps a small player above other windows on Luft. `windowScale()` is how many pixels of the screen one pixel of the window covers, for pictures drawn to the exact size.
- **A layer-shell surface**, such as a panel or wallpaper. `hideLayer` takes it off the screen, and `showLayer` brings it back at a new size, exclusive zone and margin. `focusLayer` gives the keyboard to a `<layer>` that takes it on demand, and the layer’s `onBlur` runs once the keyboard goes elsewhere. Setting `keyboard` to `none` gives it back to the window that had it. `passive` lets clicks through along the top, right, bottom and left of a `<layer>`, by that many pixels, so it can draw past its own edge without covering what is behind.
- **A lock screen**, which locks the session through `ext-session-lock-v1` until it calls `quit()`.
  - A lock screen that crashes leaves the session locked.
  - Started with `LOCK_READY_FD` set, it writes a byte to that descriptor once the session is locked and its lock screen drawn, and another when `revealSession()` starts showing it again.
  - `revealSession()` shows the session behind it, so it can fade away first.

`outputs()` lists the displays. A `<cover output={id}>` fills another display with the app's content: as the lock surface there or, for a layer-shell app, as a copy placed the same way. When the main display goes away, the app moves to another one and that display's cover closes. An app that starts without a display, or loses its last one, waits for the next.

A `<popup>` inside a node opens as its own surface next to it, such as a menu.

- It springs to its new size when its content changes.
- `onClose` runs when the compositor dismisses it, and it stays on screen until the app removes it, so it can animate out.
- `side` and `align` pick where it sits against the node, `gap` moves it away and `shift` slides it along.
- `grab={false}` keeps it from taking the keyboard and pointer.
- For a grabbed popup on a layer, give each clickable trigger a `popupTarget` name. With `onParentPress` on the popup, a primary press on the layer passes that name to the handler, or `undefined` elsewhere on the layer. Switch content or close the popup in that handler. The press does not activate the underlying button.
- Set `onKey` on a popup to handle key presses while it has focus. Global key listeners won’t receive those events. For a submenu, place a popup inside the row that opens it and use `side="right"`.

### Submenus

Use one `createSubmenu()` from `@lantharos/adler` per menu. Give each row its index. Call `open(index, true)` on Right Arrow so the child can read `focusFirst()` and highlight its first item. Call `close()` on Left Arrow or Escape in the child, or when the pointer enters a sibling without a submenu.

```tsx
const menu = createSubmenu();

<view onHover={(over) => menu.hover(index, over)} onClick={() => menu.open(index)}>
  <view>Open in</view>
  {() => menu.active() === index && (
    <popup side="right" align="start" onClose={menu.close}>
      {choices}
    </popup>
  )}
</view>
```

Adler keeps the row highlighted while the pointer moves diagonally toward the child popup. It uses the actual edge of the popup, including when the compositor flips it to the left. A menu stays open if it shrinks under the pointer. Pausing over a different row or clicking it lets that row take over.

### Fluid popups

For a panel that stretches out of its anchor, put the background or glass, radius and contents in one view inside `<popup fluid={() => !leaving()}>`. With a positive gap, a drop of the same material stretches between the panel and its anchor, then separates as the panel opens. The drop starts at the pointer’s position along the facing edge. For a context menu, use a 1 × 1 anchor at the click and `align="start"`. The drop tapers toward that point even when the menu flips to stay on screen.

A solid menu opened from the keyboard grows from the centre of its button. For nested menus, keep the row inset within the popup gap so the drop joins the edge of the parent menu. Adler draws the drop and submenu with a single outline.

For taskbar panels, set `fluidShape="sheet"`. Wider panels spread farther along the anchor edge and leave a shorter connection as they pull away. Small menus use the default `"drop"` shape.

The glass stretches a few pixels past its final size and springs back. Labels and controls follow part of that motion, scaling evenly to keep their proportions. Adler reserves space for this motion outside the popup’s layout.

Pass a number between 0 and 1 while dragging, then return a boolean to let the spring finish. Reversing direction keeps the current motion.

Keep the popup mounted for `fluidCloseMs` after setting the target to false. Cancel removal if it reopens. With reduced motion or animations off, remove it immediately.

## For shells

| Call or node | What it does |
| --- | --- |
| `toplevels()` | Lists open windows as a signal: each app's name and icon, the window's own icon in `windowIcon`, `urgent` while it waits for attention, `fullscreen`, `game`, `notResponding` once it stops answering, the `pid` of the process it belongs to, and the `identifier` capture tools know it by. A window stays one object for as long as it's open and each of its fields is a signal, so code that shows a title runs again only for that title. Copy the fields you want to keep as they were. |
| `controlToplevel` | Acts on a window from that list, including `wait` and `forceQuit` for one that stopped responding |
| `onSwipe(fingers, axis, handler)` | Follows a horizontal or vertical touchpad swipe. The handler receives the phase, progress and velocity in units of progress per second. Right and down are positive. |
| `slideWorkspaces(position)` | Tracks a fractional workspace index under the fingers. Finish with `settleWorkspaces(index, velocity)`, including when a swipe is cancelled. |
| `peek("hide")` | Hides windows immediately while the shell draws previews. Restore them with `peek(false)`. |
| `workspaces()` | Gives the number of workspaces and the active one as a signal. `activateWorkspace` and `stepWorkspace` switch, `onWorkspacePointed` says when keys or the wheel picked one, and each window says its `workspace`, whether it's `sticky` and which `displays` it can move to |
| `launching()` | Lists the apps that are starting |
| `timeZoneChanged()` | Makes `Date` and `Intl` use the computer’s time zone again after it changed |
| `<decoration toplevel={id}>` | Becomes that window's title bar. Dragging moves the window, double-clicking maximizes it, `onMenu` gets right-clicks and the window menu the app asks for, and popups open from the title bar. |
| `<sheet toplevel={id} top={px}>` | Opens over that window, from `top` pixels below its top edge, and moves, minimizes and closes with it. The window's keyboard focus goes to it, and its `onKey` gets those keys. `top` can change while it's open, and `onColor` gets the colour of a titlebar the app draws itself. |
| `represents` | Tells the compositor which windows a button minimizes to |
| `<preview toplevel={id}>` | Shows that window's live picture, scaled to fit |
| `shortcut()` | Binds keys that work wherever the focus is, such as Super on its own. `lockScreen` keeps them on the lock screen, `repeats` repeats them while held, and `pressed` gets the pointer's output. |
| `inhibitShortcuts()` | Sends the window the keys the desktop uses itself, such as Super, until what called it goes away. Use it to record a shortcut. |
| `lockKeys()` | Follows Caps Lock and Num Lock |
| `inputSources()` and `activateInputSource` | List and switch the keyboard layouts and input methods picked in Settings. An input method's own menu comes as `properties`, and `activateInputProperty` picks from it. |
| `idle(ms, { idled, resumed })` | Says when the person has been away that long, and when they come back |
| `screen()` | Gives the size of the app's output |

## Apps and data

- `apps()` reads desktop entries, `app(id)` one of them, both with the name and icon the person chose for the app and in their app icon style, and `appRunning(program)` the app whose entry runs a program file.
- `launch` starts an app, with files for apps whose `opensFiles` is set, and marks it as starting. An app with `Terminal=true` opens in Luft's Terminal, or in another installed one when Luft's isn't there.
- Programs started with `launch`, `open` and `run` get the person's environment from their systemd, not the shell's.
- `open` opens a link or file in the app picked for it.
- `run` starts a program on its own, so it stays open when the app that started it ends. `spawn` starts a helper that belongs to the app.
- `after` and `every` run timers.
- An error in a handler, effect or timer is logged with its stack, and the app keeps running. A program can pass a function to `report_script_errors` to get each of them too, once for every place they come from.
- Rust code publishes topics through feeds, which scripts read with `feed`, and `post` sends a value back to Rust.
- From Rust, `installed_apps()` lists the apps shown in menus with their icon name and icon file, `find_app` and `find_icon` look one up, `default_app` gives the app picked for a file type or link and `app_in_category` one of a kind, such as `Calculator`, and `data_folders()` gives the folders desktop entries and icons are read from, to watch for apps that come and go.
- `Image::styled_svg` draws an SVG with an extra style sheet on top of its own, such as one that recolours parts of a symbolic icon by class.
- Windows of Steam games, whose app id is `steam_app_<id>`, get the game's name and icon from the Steam library. These are saved as a desktop entry so other apps find them too.
