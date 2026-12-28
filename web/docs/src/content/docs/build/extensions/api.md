---
title: The API
description: Everything the extension API object offers, version 1.
sidebar:
  order: 3
---

The default export of `extension.js` gets one object. The basics are always there; the rest only when the manifest asks for it. The types are in `@luft/extension-api`, and they say the same as this page.

Everything an extension adds returns a `Disposable` with `dispose()`, to take it away early. When the extension is turned off, Roof disposes whatever is left. A callback that throws, or that doesn't return within ten seconds, turns the extension off.

An extension in your own folder runs in a sandbox and gets this same object, without the parts that only work inside the desktop; the [manifest reference](/build/extensions/manifest/#in-a-sandbox) lists them.

## Basics

| Member | Is |
| --- | --- |
| `id`, `version` | From the manifest |
| `path` | The extension's folder |
| `dataPath` | A folder of its own for files it writes, kept across updates and deleted with the extension |
| `t(id, args?)` | A message from its translations, in the desktop's language |
| `open(uri)` | Opens a web link in the browser, or a file or folder in the app that opens it |
| `openSettings()` | Opens the extension's page in Settings |
| `pickFiles({ title, kind, multiple? })` | Lets people pick pictures (`images`), sounds (`sounds`), calendars (`calendars`), small text files such as JSON or TOML up to 1 MB (`text`), for something people share as a file, or a `folder` with the file chooser, right after they used the extension, such as from a button on its Settings page. Luft keeps copies in `dataPath` and returns their paths, or none when they cancel. A folder comes with the files directly inside it, up to 32 of up to 8 MB each |
| `chooseFiles({ title, folder?, multiple? })` | Lets people choose files, or a folder, with the file chooser, right after they used the extension. Resolves to their full paths where they are, or none when they cancel, for what its helper reads or a folder it saves into. Rejects in a sandbox, which can't reach them |
| `deleteFile(path)` | Deletes a file or folder in `dataPath`, such as a picked picture no longer used |
| `readText(path)` | A text file in the extension's folder or `dataPath`, or `null` when it isn't there |
| `writeText(path, text)` | Writes a text file in `dataPath`, without holding up the desktop and in one go: a crash or a power cut leaves the old contents or the new ones, never a part. Resolves once it's on disk |
| `saveFile({ title, name, text })` | Asks people where to save a text file with the file chooser, right after they used the extension. Resolves to whether it was saved |
| `onDisable(cleanup)` | Runs `cleanup` when the extension is turned off, after everything it made is gone |
| `settings.get(key)` | A declared setting's value |
| `settings.set(key, value)` | Changes a declared setting; Settings shows the change at once. A value that doesn't fit throws |
| `settings.onChanged(changed)` | Runs `changed(key)` when a setting changes, here or in Settings |
| `storage.get(key)`, `storage.set(key, value)`, `storage.delete(key)`, `storage.keys()` | Values it keeps for itself, anything JSON holds, up to 1 MB in all. They're written soon after a change and when it's turned off |
| `secrets.get(key)`, `secrets.set(key, secret)`, `secrets.delete(key)` | Passwords and sign-in tokens, kept encrypted in the keyring. `get` resolves to `null` when there's none. They're deleted with the extension |
| `peers.handle(name, answer)`, `peers.request(id, name, value?)`, `peers.handles(id, name)`, `peers.onChanged(changed)` | Requests between extensions, see [peers](#peers) |
| `timers.timeout(ms, callback)`, `timers.interval(ms, callback)` | Timers that stop with the extension. They only count time the computer is awake |
| `timers.onClockChanged(changed)` | Runs `changed(cause)` when the time jumped, with `wake`, `clock` or `time-zone`. Something waiting for a time of day sets its timer again here, and needs no timer of its own to notice |
| `session.active`, `session.onChanged(changed)` | Whether someone is using the desktop: signed in and not locked |
| `desktop.wallpaperVisible`, `desktop.onChanged(changed)` | Whether the wallpaper shows anywhere: windows leave some uncovered, nothing is full screen, the screen isn't locked |
| `power.onBattery`, `power.saving`, `power.onChanged(changed)` | Whether it runs on battery, and whether power saver is on. Do less while it is |
| `widgets.add(options)` | Adds a widget to the widget library, see [widgets](#widgets) |
| `appearance.accent`, `appearance.wallpaperAccent`, `appearance.dark`, `appearance.colors`, `appearance.font`, `appearance.textScale`, `appearance.squareCorners`, `appearance.reducedMotion`, `appearance.onChanged(changed)` | The accent colour and the colour the wallpaper suggests as `#rrggbb`, whether the dark style is on, the current style's colours by role, the interface font, how much larger text is, whether corners are square, and whether people asked for less motion or turned animations off |

## wallpaper

`wallpaper.addLayer(options)` draws a GLSL shader across each display, over the wallpaper. It only draws while it's active, the wallpaper shows on a display, animations are on and the computer isn't saving power; it fades in and out, and holds nothing on screen otherwise.

| Option | Is |
| --- | --- |
| `declarations` | Uniforms, constants and functions |
| `shader` | Statements run for every pixel. They read `vec2 layer_position` (pixels from the display's top left) and `vec2 layer_size` (the display's size), and set `vec4 layer_color`, premultiplied |
| `frame(frame)` | Runs before every frame it draws |
| `active` | Whether it starts active; it does unless `false` |
| `depth` | `above-windows`, the default, also draws over windows, so drops can land on them; leave the windows' rectangles clear to keep them readable. `below-windows` draws between the wallpaper and the windows |
| `throughTaskbar` | Set to `true` to show a `below-windows` layer through the taskbar when the glass blurs only the wallpaper. The taskbar controls stay on top. |
| `atlases` | Names of picture atlases the shader samples, filled with `setPictures`, see below |
| `area(display)` | The part of each display to cover, such as a band along the bottom, a list of rectangles, such as both sides, or `null` to leave a display out. `display` has `index`, `primary`, `width` and `height`. The shader only runs there, which costs far less than the whole display |

`frame` has `time` (seconds, wrapping every hour), `elapsed` (seconds since the last frame, 0 after a pause) and `displays`, with one entry for each rectangle of `area`. Each entry has `index`, `part` (which rectangle it draws, counting from 0), `primary`, `width`, `height`, `windows` (outlines topmost first, relative to the display: each window's rectangle and the `radii` of its corners, top left, top right, bottom right and bottom left, 0 where it's square), `taskbar` (the taskbar's rectangle), `taskbarOutlines` (the taskbar's own shape: the bar, or each island when it floats in islands, with their rounded ends and the `edge` of the display each sits on), `uniform(name, ...values)` for `float` to `vec4`, and `uniformArray(name, components, values)` for arrays. For an outline passed as `vec4` rectangle and radii, the shader has `outline_distance(point, rect, radii)`, the distance to its edge, negative inside, `outline_corner_reach(rect, radius)`, how far along each side a corner bends, and `outline_corner_inset(rect, radius, depth)`, how far in from one side the corner's edge is at `depth` in from the other. The layer has `active`, to start and stop it, `reshape()`, to ask for `area` again after what it depends on changed, and `setPictures(atlas, paths)`, which packs up to eight pictures from the extension's folders into one of its atlases, each scaled to fit 128 pixels, keeping up to 16 frames of animated GIF and WebP pictures, 64 in all. Packing happens in the background, so the atlas keeps the pictures it had, or a count of 0, until the new ones are ready. An atlas named `pictures` declares `sampler2D pictures`, `vec2 pictures_grid` (its columns and rows of square cells), `float pictures_count` and `vec4 pictures_pictures[8]`: each picture's first cell, frame count, frames a second, and width over height.

```js
const layer = ext.wallpaper.addLayer({
  declarations: 'uniform float glow;',
  shader: 'layer_color = vec4(glow, glow * 0.6, 0.0, glow) * (1.0 - layer_position.y / layer_size.y);',
  frame: ({ time, displays }) => displays.forEach(display => display.uniform('glow', 0.2 + 0.1 * Math.sin(time))),
});
```

### Sprites

`wallpaper.addSprites()` is for a few small things that live on the desktop, where a shader across the screen would be far too much. Sprites sit between the wallpaper and the windows, so windows cover them by themselves, and they take no shader and no frame clock: nothing runs and nothing's drawn until you move one, and then only its own few pixels.

| Member | Is |
| --- | --- |
| `loadSheet({ path, cell, smooth? })` | Cuts a picture of square frames `cell` pixels wide into frames, row by row. Returns a sheet with `columns`, `rows` and `cell`, and throws when the picture can't be read or isn't a whole number of frames |
| `add(options)` | Adds a sprite: its `sheet`, about how tall it shows as `height`, and optionally `onClick()`, `onPicked()`, `onCarried(point)` and `onDropped(point)`. With `onPicked`, people can pick it up: Luft moves it with the pointer, above the windows, and `point` says the `display`, `x` and `y` of its feet |
| `onFrame(step)` | Runs `step(seconds)` before each frame until it returns false, for what's moving right now |
| `lift(lifted)` | Shows smooth sprites above the windows, or back below them |
| `dispose()` | Takes them all away |

A sprite has `place({ display, x, y, frame, flipped? })`, which shows it with its feet at that point and only touches what's changed, `describe(label)`, what screen readers call it, and `sizeOn(display)`, its size there. It shows a whole number of screen pixels per pixel of its sheet, the nearest to `height`, so pixel art stays crisp at every display scale. It takes clicks only on what shows of it; the desktop keeps every other pixel.

For painted art rather than pixel art, load the sheet with `smooth: true` and add sprites with `smooth: true`. They show at exactly `height`, filtered, and `place` also takes `rotation` in degrees, `opacity` from 0 to 1, `scaleX` and `scaleY`, all around a `pivot` you give as parts of the frame, such as `[0.5, 0]` for a lantern hanging from its top. Give each a `display`, the main one otherwise: it's cut off at that display's edges. They stack in the order you add them, and nothing is drawn for one at opacity 0.

Add `pressable: true` to a smooth sprite to take presses on what shows of it, and hear about them through `wallpaper.followPointer({ areas, onPointer })`. It tells you what the mouse and fingers do on the bare desktop and your own sprites, inside `areas` (each with a `display`, `x`, `y`, `width` and `height`) and nowhere else, so it costs nothing while the pointer is elsewhere. Windows in front stop it by themselves. `setAreas` replaces the areas, and `dispose()` stops it.

| Member of the event | Is |
| --- | --- |
| `id` | 0 for the mouse. Each finger has its own number while it's down |
| `kind` | `mouse` or `touch` |
| `phase` | `move`, `down` and `up` for the primary button or a finger, and `gone` when it left the areas or the desktop, such as a window opening under it |
| `display`, `x`, `y` | Where it is, except for `gone` |
| `time` | When it happened, in milliseconds, to work out how fast it goes |
| `sprite` | The pressable sprite a press landed on, until it's let go. Such a press goes on outside the areas. Null on the bare desktop |

Following only listens: a press on the bare desktop still does what it always does, and right-clicks on a sprite open the desktop's menu.

To know what's where, `wallpaper.surfaces` lists each display with `index`, an `id` that stays the same across restarts and plugging it in again, `primary`, `x`, `y`, `width`, `height`, `scale`, `workArea`, `fullscreen`, `windows` and `taskbar`. Windows and taskbar pieces are outlines as in `frame.displays`, each with an `id` that lasts as long as it does. `wallpaper.onSurfacesChanged(changed)` runs before the next frame after any of them moved, appeared or went, at most once a frame, and never while nothing changes.

```js
const sprites = ext.wallpaper.addSprites();
const sheet = sprites.loadSheet({ path: 'cat.png', cell: 24 });
const cat = sprites.add({ sheet, height: 48, onClick: () => ext.notifications.send({ title: 'Meow' }) });
const [{ index, height }] = ext.wallpaper.surfaces;
cat.place({ display: index, x: 200, y: height, frame: 0 });
```

## quickSettings

`quickSettings.addToggle(options)` adds a tile people can place or remove, with `title`, `icon`, `subtitle`, and either `setting` (a switch setting it reflects) or `checked` and `onToggled(checked)`. `menu` adds an arrow with entries:

| Entry | Shows |
| --- | --- |
| `{ setting: key }` | A switch as an entry with a check mark, a choice as one entry per option, a slider as a slider. It hides while its [`depends`](/build/extensions/manifest/#showing-a-setting-only-when-it-applies) says so |
| `{ label, checked?, onActivate }` | An entry that runs something |
| `'separator'` | A line |
| `'settings'` | Opens the extension in Settings |

The toggle has `update(changes)`.

## taskbar

`taskbar.addItem({ icon, label, onClick?, menu? })` adds a button next to the clock. `menu` takes the same entries as a quick settings menu, without settings; it opens on a right click, or on any click without `onClick`. The item has `update(changes)`.

`taskbar.addElement(options)` adds an element that Roof draws from views, like a pop-up's. People decide where it goes: on any edge of the display, in a group of its own or inside another one. The extension never places it; it describes what it shows for wherever it is.

| Option | Is |
| --- | --- |
| `key` | Names it among the extension's elements, lowercase with dashes. Where people put it is kept by this, so keep it across versions |
| `label` | What screen readers call it, and its name where people arrange the taskbar |
| `content(layout)` | The view it shows. `layout` has `vertical` (it runs along a side of the display), `thickness` (the room across it), `button` (a taskbar button's size) and `icon` (the size of the network, volume and other taskbar icons, which icons in it should match) |
| `expanded(layout)` | What it grows to under the pointer, smoothly |
| `shown` | Whether it shows; a hidden element takes no room, and comes and goes smoothly |
| `onClick()`, `menu` | A click outside its controls, and a menu on a right click |
| `onExpandedChanged(expanded)` | It grew under the pointer or shrank back, for what only needs updating while it's grown |
| `onDrop(paths)` | Files were dropped on it from Rover or another app, by their full paths. It lights up while files are dragged over it. Not in a sandbox |

The element has `update(changes)`, `refresh()` to ask for its views again, and `dispose()`. Pop-ups can be anchored to it. Make every `content` fit both directions and a thin bar, down to 28px; to let people choose where it sits from the extension's own page, put a `taskbar-place` item on the extension's Settings page.

## popups

`popups.open(options)` opens a pop-up that Roof draws in Luft's style from a description of its content, and returns it with `open`, `update(content)` and `dispose()`, which closes it.

| Option | Is |
| --- | --- |
| `anchor` | A taskbar item it made, `'pointer'`, a place on the display under the pointer (`'top-left'`, `'top'`, `'top-right'`, `'left'`, `'center'`, `'right'`, `'bottom-left'`, `'bottom'`, `'bottom-right'`), or a point `{ x, y }` |
| `title` | What screen readers call it, and a window's title |
| `content` | What it shows, see below |
| `kind` | `panel`, the default, takes the keyboard while it's open, into its first text field if it has one, and closes on Escape, a click elsewhere, or when something else opens. `window` floats above the windows without taking the keyboard, has a title and a close button, and can be dragged |
| `width` | 200 to 560 pixels; 340 without it. The height follows the content |
| `chime` | Plays Luft's notification sound as it opens, for something waiting on people, such as a transfer to accept. It stays quiet during Do Not Disturb and when people turned notification sounds off |
| `onClosed()` | Runs once when it closes, however it closes |

Content is a tree of Luft's own controls, so a pop-up looks and behaves like the rest of the desktop and can't break it. `update` keeps every control that stayed in its place and kind, so a slider being dragged or a field being typed in carries on.

| View | Has |
| --- | --- |
| `{ type: 'column' \| 'row', children, spacing?, align? }` | Children one under or beside the other. `align` is `start`, `center`, `end` or `fill`. A column that fills also takes the room its row has left |
| `{ type: 'text', text, style?, maxWidth?, marquee? }` | `title`, `body`, `caption`, or `number` for digits that keep their width. Text wider than `maxWidth` ends in an ellipsis, or with `marquee` slides along once when it changes and while the pointer is over it |
| `{ type: 'icon', icon, size? }` | An icon |
| `{ type: 'image', path, width, height, radius?, progress?, fill? }` | A picture from the extension's folders, or a player's artwork, with rounded corners. `progress`, 0 to 1, draws a thin ring around a round picture, such as how far along a track is. `fill` grows it to the room its stack gives it, cropped to cover, such as artwork filling a widget |
| `{ type: 'button', label?, icon?, iconOnly?, style?, small?, disabled?, onActivate }` | `style` is `default`, `primary` or `flat`; `small` makes it smaller, such as controls under a title in the taskbar |
| `{ type: 'switch', label, checked, onToggled(checked) }` | A switch with its label |
| `{ type: 'slider', label, value, onChanged(value) }` | A slider from 0 to 1 |
| `{ type: 'entry', label, placeholder?, text?, onChanged?(text), onSubmit?(text) }` | A text field; `onSubmit` runs on Enter |
| `{ type: 'item', title, subtitle?, icon?, checked?, onActivate? }` | A row to pick, as in a list of results |
| `{ type: 'progress', value }` | A bar from 0 to 1 |
| `{ type: 'ring', value, size?, thickness?, icon?, text? }` | A ring filled from the top, 0 to 1, such as how far along a timer is, with an icon or a short text inside. 48 pixels across and 5 thick without them |
| `{ type: 'spinner', size? }` | Something going on whose end isn't known yet, such as looking for something. Never next to a progress bar or a percentage, which already show it |
| `{ type: 'separator' }`, `{ type: 'spacer' }` | A line, and room that pushes the rest apart |

```js
const item = ext.taskbar.addItem({
  icon: 'alarm-symbolic',
  label: 'Timer',
  onClick: () => ext.popups.open({
    anchor: item,
    title: 'Timer',
    content: { type: 'column', children: [
      { type: 'text', text: '25:00', style: 'number' },
      { type: 'button', label: 'Start', style: 'primary', onActivate: start },
    ] },
  }),
});
```

## shortcuts

An extension that declares `[[shortcuts]]` gets `shortcuts.onActivated(key, activated)`, which runs when people press that shortcut anywhere but the lock screen, and `shortcuts.label(key)`, what it's set to as people read it, such as `Super+Alt+V`, or `null` while it has none.

## typing

`typing.type(text)` types into whatever has the keyboard, as if people typed it, and returns whether it could. It only works within ten seconds of someone using the extension, through its shortcut, a pop-up, taskbar item, quick settings tile, notification or search result, and the taskbar shows that it typed. A panel of the extension that's open closes first, so the text goes where it was going.

## sounds

`sounds.play(path, options?)` plays a sound file from the extension's folder, such as Ogg, FLAC or WAV, and returns it with `playing`, `setVolume(volume, fade?)`, `stop(fade?)`, `onEnded(ended)` and `dispose()`, which stops it at once. Fades are in milliseconds.

| Option | Is |
| --- | --- |
| `volume` | 0 to 1; 1 without it |
| `loop` | Plays it again from the start without a gap until it's stopped |
| `fadeIn` | Milliseconds to fade in over |

Everything an extension plays goes through one stream with its name, which people can turn down in Sound settings, and goes quiet while the screen is locked. With `locked-sounds`, `lockedSounds.keep()` keeps it playing while the screen is locked until it's disposed, for sounds people expect to keep hearing, such as ones to fall asleep to. `sounds.volume` sets the volume of all of it. Files are decoded once and kept while they play, so keep loops to a minute or so.

## inputSounds

Sounds for key presses and mouse clicks, with `input-sounds`. Your extension never hears of a press: not which key, not how many, not when. You hand Luft the files, and it plays them itself, within milliseconds of the press.

```js
ext.inputSounds.keys = 0.7;
ext.inputSounds.clicks = 0.5;
const problem = await ext.inputSounds.load({
  key: ['sounds/key-1.flac', 'sounds/key-2.flac'],
  space: ['sounds/space.flac'],
  enter: ['sounds/enter.flac'],
  backspace: ['sounds/backspace.flac'],
  click: ['sounds/click.flac'],
});
```

| Member | Is |
| --- | --- |
| `load(files)` | Decodes these ahead and switches to them once they're all ready. Each kind is a list, and a press plays one of them at random. Files can be up to a second long. Resolves with the name of a file that can't be played, in which case the files before keep playing, or with `null` |
| `keys`, `clicks` | How loud each is, 0 to 1. At 0, Luft stops looking at them |
| `preview(sound, level?)` | Plays one of `key`, `space`, `enter`, `backspace` or `click`, so people can hear it |

`key` is a letter or any other key: Luft tells nothing else apart. The volume keys and the power key don't sound, and held keys sound once. Each press varies slightly in pitch and level. Nothing plays while the screen is locked or while a password field has the keyboard, and `preview` doesn't either.

## audioLevels

`audioLevels.playing` and `audioLevels.onPlayingChanged(changed)` tell whether any app plays sound. `audioLevels.listen(bands)` starts listening to everything the computer plays, split into 1 to 64 bands from low to high, and returns a listener with `read()` and `dispose()`. `read()` gives `{ level, bands }`, all 0 to 1, and is cheap enough to call in every frame of a wallpaper layer. Roof only listens while a listener is open and something plays, so an open listener costs nothing in silence. For a visualizer, use `drawingChanged` to listen only while Roof draws the layer. Covering the wallpaper, turning off animations or entering power saver pauses it.

```js
let listener;
const layer = ext.wallpaper.addLayer({
  depth: 'below-windows',
  area: ({ width, height }) => ({ x: 0, y: height - 200, width, height: 200 }),
  active: ext.audioLevels.playing,
  drawingChanged(drawing) {
    if (drawing) listener = ext.audioLevels.listen(16);
    else listener.dispose();
  },
  declarations: 'uniform float bass;',
  shader: 'float a = bass * (1.0 - (layer_size.y - layer_position.y) / 200.0); layer_color = vec4(a, a * 0.7, a * 0.4, a);',
  frame: ({ displays }) => {
    const { bands } = listener.read();
    for (const display of displays) display.uniform('bass', bands[0]);
  },
});
ext.audioLevels.onPlayingChanged(() => (layer.active = ext.audioLevels.playing));
```

## Settings page

Without anything else, an extension's page in Settings → Extensions lists the settings its manifest declares. `settingsPage.describe(build)` gives it a page of its own instead: `build` returns sections, each with an optional `title` and `description` and its `items`, and Settings draws them with its own controls. Roof calls `build` only while Settings shows the page, when it opens, after a declared setting changes and after `settingsPage.refresh()`. While the extension is off, Settings shows none of its settings.

| Item | Shows |
| --- | --- |
| `{ setting: key }` | A declared setting, as Settings shows it, hidden while its [`depends`](/build/extensions/manifest/#showing-a-setting-only-when-it-applies) says so |
| `{ type: 'row', title, description?, value?, onActivate? }` | A line with a value at its end, which opens something with `onActivate` |
| `{ type: 'switch', title, description?, checked, onToggled(checked) }` | A switch for a value the extension keeps itself |
| `{ type: 'choice', title, description?, value, options, onChanged(value) }` | Options as `{ value, label, image? }`, with text labels |
| `{ type: 'slider', title, description?, value, min, max, step?, unit?, onChanged(value) }` | A slider |
| `{ type: 'button', title, description?, label, danger?, onActivate() }` | A row with a button |
| `{ type: 'entry', title, description?, value, placeholder?, onSubmit(text) }` | A text field, submitted on Enter or when it loses focus |
| `{ type: 'preview', image, description }` | A picture across the page |
| `{ type: 'list', items, empty? }` | Rows of `{ title, description?, image?, actions? }`, where actions are `{ label, danger?, onActivate() }` |
| `{ type: 'text', text }` | A paragraph |
| `{ type: 'sprite', title, description?, image, cell, columns, frames, rate, checked?, onToggled?, actions? }` | A row with a small animation at its start: `frames` of a sheet of `cell` pixel frames, `columns` wide, looping `rate` times a second, with an optional switch and buttons |
| `{ type: 'page', key, title, value?, sections }` | A row that opens a page of its own, the way Settings' own pages open, for an area with many settings. `value` is what the row shows at its end, such as what's on there. Its sections hold every item but another page; `luft-settings:extensions/<id>/<key>` opens it, and searching Settings finds the declared settings on it |
| `{ type: 'group', title, description?, value?, items }` | A row that opens a dialog with more items, for what would crowd the page, such as the finer controls of one effect or a list people manage. It shows while any of its items does, and can't hold another group |
| `{ type: 'taskbar-place', element }` | Where one of its taskbar elements sits, by its key. People choose it there, or drag the element in Settings' taskbar preview |

Images are files in the extension's folder or data folder. Callbacks run in the extension like any other.

```js
ext.settingsPage.describe(() => [
  { title: 'Look', items: [{ setting: 'style' }, { setting: 'color' }] },
  { title: 'Saved', items: (ext.storage.get('saved') ?? []).map(name => ({ type: 'row', title: name })) },
]);
```

## calls

`calls.active` says whether people are in a call: an app records from the microphone or films with the camera. Luft's own dictation doesn't count. `calls.microphone` and `calls.camera` say which, and `calls.onChanged(changed)` runs when a call starts or ends. A call ends a few seconds after both are let go, so it doesn't end while an app switches devices.

```js
ext.calls.onChanged(() => (ext.sounds.volume = ext.calls.active ? 0 : 1));
```

## doNotDisturb

`doNotDisturb.hold()` holds back other notifications' banners and sounds until the hold ends, the way Do Not Disturb does, such as during a work session. Urgent notifications, apps people let through Do Not Disturb and the extension's own notifications still show, and what comes in waits in the notification center. The hold has `held`, a list of `{ app, count }` with the apps that sent something and how many of those are still there, most first, and `onHeld(changed)`. The extension never sees what the notifications say.

`release()` ends the hold and returns `held`, for the extension to sum up itself. Disposing the hold, or the extension being turned off, ends it too, and then Luft sums it up with a notification of its own. `doNotDisturb.holding` and `doNotDisturb.onChanged(changed)` tell whether notifications are held back at all, by Do Not Disturb or any extension.

## screenEffects

Shaders on windows, on whole displays and on the taskbar and panels, for extensions that change how the desktop looks. Everything here draws over what people see, so Settings and Schelf say so plainly. Nothing runs and nothing is attached for an effect you haven't added, so an extension with everything turned off costs nothing.

| Call | What it draws | Costs |
| --- | --- | --- |
| `addWindowOverlay(options)` | Over or around windows, without reading them | A little shader |
| `addWindowShader(options)` | A window's own pixels | A texture for each window |
| `addWindowTransition(options)` | A window while it opens or closes | Nothing in between |
| `addDesktopFilter(options)` | A whole display, after everything else | A pass over the display each frame something changes |
| `addSurfaceOverlay(options)` | The taskbar, Quick settings, Start or notifications, over what they show | A little shader |

Every option list takes a `label`, the effect's name for the notification when Roof has to turn it off, and these:

| Option | Means |
| --- | --- |
| `animated` | It moves by itself: `true` for 30 frames a second, or another rate. Leave it out when nothing moves, so nothing draws until something changes. It stops on the lock screen, with the display off, in power saving, with reduced motion and after 30 seconds without input |
| `fullscreen` | It stays over something fullscreen. Off, which is the default, games and videos go straight to the screen. On, every frame goes through the compositor first |
| `onProblem(problem, detail)` | Roof turned it off, for `'shader'` or `'slow'`, and told the person |

An effect returns an object with `set(name, ...values)` for `float` to `vec4` uniforms, `problem`, and `dispose()`. Window effects also take `match(window)`, which gets `{ appId, kind, focused, maximized, fullscreen }`, with `appId` as `screenEffects.apps()` lists it, and says whether the effect goes on it, and `refresh()` asks it again.

```js
const border = ext.screenEffects.addWindowOverlay({
  label: 'Border',
  margin: 0,
  inset: 3,
  declarations: 'uniform vec3 color;',
  shader: `
    float edge = clamp(0.5 - (abs(outline_distance(outline_position) + 1.0) - 1.0) * outline_scale, 0.0, 1.0);
    outline_color = vec4(color, 1.0) * edge;`,
  match: window => window.focused,
  followsFocus: true,
});
border.set('color', 0.5, 0.96, 0.54);
```

An overlay gets `outline_position` in pixels from the top left of the window's frame, and sets `outline_color`, premultiplied, so a colour with alpha 0 adds light. `outline_distance(position)` is the distance to the window's edge, around its real corners, negative inside, `outline_inside(position)` is how much of a pixel is inside, `outline_corner_reach(radius)` how far along each side a corner bends, since corners are superellipses that reach further than their radius, and `outline_size`, `outline_scale` and `outline_time` say the rest. `outline_app_color` is the app's own colour, the colour its icon is mostly drawn in, and negative while it isn't known or for an app without one, so the shader can use a colour of its own then. Luft only looks it up for a shader that uses it. `margin` is how far it may draw outside the frame and `inset` how far in; without `inset` it covers the whole window, and with it only the band redraws.

A window shader gets `window_uv` and `window_color` and changes `window_color`. `window_sample(position)` reads any other pixel, `window_frame` is where the frame sits in the texture, as x, y, width and height from 0 to 1, since the texture also holds the app's own shadows, and `window_size` and `window_time` say the rest, with `window_app_color` the app's colour as for overlays. Keep alpha as it is, and rounded corners stay. A transition is the same with `window_progress` going from 0 to 1 over its `duration`, for the `kinds` it names, `open` and `close`.

A filter has `passes`, each with a `shader` and maybe `declarations` and a `scale`. All but the last draw into their own texture at that part of the display's size, for things like bloom, and later passes read them as `cogl_sampler1` and up; the scene is `filter_scene(position)`. A pass gets `filter_uv` and `filter_color` and changes `filter_color`; `filter_size` is the display in pixels and `filter_scale` its display scale, for sizes that should look the same at 100% and 200%. Put everything you want into one shader, since a display takes one filter. `captured: true` shows the filter in screenshots and recordings, which by default don't show it, like night light. `setPasses` changes the shaders, `setReach` the reach and `setCaptured` the setting. `play(milliseconds)` moves `filter_play` from 0 to 1 over that time and back to 0, for something that happens now and then, such as a glitch every few seconds: the filter only redraws while it plays, and doesn't play while animated effects rest.

For a filter that bends the whole screen, set `warps: true` so the pointer bends with it. With `scope: 'desktop'` only the wallpaper and taskbar bend. Give the filter a `shownAt(x, y)` function that returns the point's new position as `[x, y]`. Both positions run from 0 to 1 across the display. The shader looks up where a pixel came from, while `shownAt` says where it ends up. Over windows the pointer stays in place.

Roof samples `shownAt` on a grid when it builds the filter or replaces its passes. Keep the mapping smooth and independent of time. Set `reach` to the furthest the filter moves a pixel as a fraction of the display size, so moving objects redraw in full.

`check({ kind, shader, declarations })`, with `kind` `window`, `overlay` or `filter`, tries a shader on this computer's driver and returns what's wrong with it. An effect whose shader doesn't compile never goes on the screen: it has a `problem`, and your extension keeps running. An effect that makes frames very slow comes off by itself, the most expensive first.

`Ctrl`+`Alt`+`Esc` turns every effect of every extension off until people turn them back on. `off` and `onOffChanged(changed)` follow it, `shortcut` says what it's set to, and `turnBackOn()`, right after people used your extension, ends it. Say so on your page, since it's what they'll look for when they can't read the screen.

`setAppLines('lines' | 'scanlines' | 'none')` asks Luft's apps to draw lines through their own styles. `apps()` lists the apps on the computer, for rules about them.

## network

`network.fetch(url, options?)` sends an HTTPS request to one of the hosts `[network]` names and resolves to the whole response: `status`, `ok`, `headers` with lowercase names, `text` and `json()`. Other hosts are refused. Options are `method`, `headers`, `body` as a string and `timeout` in seconds, 20 without it. Responses are read up to 4 MB, and a request that can't reach the host rejects.

```js
const response = await ext.network.fetch('https://api.example.com/v1/count', {
  headers: { authorization: `Bearer ${await ext.secrets.get('token')}` },
});
if (response.ok) ext.storage.set('count', response.json().count);
```

## peers

Extensions can ask each other to do things. `peers.handle(name, answer)` answers requests named `name` with what `answer(value, from)` returns, until disposed. `peers.request(id, name, value?)` asks the extension with that id and resolves to its answer, or rejects when it doesn't run or doesn't handle `name`. `peers.handles(id, name)` says whether it does, and `peers.onChanged(changed)` runs when an extension starts or stops answering something. Values are copies of what JSON holds.

Soundscapes answers `play`, with `{ wasPlaying }`, and `pause`:

```js
if (ext.peers.handles('com.lantharos.Soundscapes', 'play')) await ext.peers.request('com.lantharos.Soundscapes', 'play');
```

## search

`search.addProvider({ title, search(query) })` adds results to Start. `search` returns, or resolves to, results with `title`, `description?`, `icon?` and `activate()`. Start shows the first five under `title` and drops answers to queries that are no longer typed.

## notifications

`notifications.send({ title, body?, icon?, urgent?, onActivate?, actions? })` shows a notification from the extension. `actions` are `{ label, onActivate }`. Disposing it withdraws it.

`notifications.heldBack` says whether banners are held back right now, by Do Not Disturb or an extension such as Focus, and `notifications.onHeldBackChanged(changed)` says when that changes, for what should be seen rather than land in the notification center unnoticed.

## clipboard

`clipboard.setText(text)` copies text, `clipboard.setImage(path)` a PNG, JPEG, WebP or GIF picture by its full path, resolving once it's there, and `clipboard.setFiles(paths)` files and folders, to paste in Rover and other apps, sandboxed ones too. It's as if people copied them, so clipboard history keeps them too. Reading the clipboard isn't offered.

## fileActions

`fileActions.add(options)` adds an entry to the menu Rover opens on files and folders. Rover draws it in its own style, and the extension gets the full paths of what people chose when they pick it.

| Option | Is |
| --- | --- |
| `key` | Names it among the extension's actions, lowercase with dashes |
| `label`, `icon` | What the entry says, and its icon. Rover's menu uses thin outlined icons, so ship an outlined SVG in the extension's folder (such as `icons/menu/printer.svg`, drawn with 2 px strokes on a 24 px grid) rather than a filled theme icon, which looks heavier beside them |
| `on` | Which files and folders it shows for: `kind` (`files`, `folders` or `any`), `types` (MIME types such as `image/png`, or `image/*` for a whole group), `extensions` (such as `pdf`, without the dot) and `multiple` (`false` hides it while several are chosen). It shows for everything when left out |
| `items()` | Gives the entry a menu of its own, of `{ key, label, icon?, disabled?, keepsMenuOpen? }` and `'separator'`. `disabled` greys out a placeholder such as "No printers"; `keepsMenuOpen` leaves the menu open when chosen, for an entry such as "Look again" whose results show up in place |
| `onOpened()` | People opened its menu, such as to look for printers again |
| `onActivate(paths, choice?)` | People chose it, or one of its entries by `key` |
| `shown` | Whether it shows |

The action has `update(changes)`, `refresh()` to ask for `items()` again when what they show changed, and `dispose()`. Rover keeps what it last got, so the menu opens without waiting on the extension.

```ts
const print = ext.fileActions.add({
  key: 'print',
  label: ext.t('print-on'),
  icon: 'icons/menu/printer.svg',
  on: { kind: 'files', extensions: ['pdf'] },
  items: () => printers.length
    ? printers.map(printer => ({ key: printer.id, label: printer.name }))
    : [{ key: 'nobody', label: ext.t('no-printers'), disabled: true }],
  onActivate: (paths, printer) => printer && printOn(printer, paths),
});
```

## widgets

`widgets.add(options)` offers a widget in the [widget library](/desktop/widgets/). People put it on their desktop as often as they like, in the sizes it has, and Roof draws each from views, on glass or straight on the wallpaper. It shows up under the extension's name.

| Option | Is |
| --- | --- |
| `key` | Names it among the extension's widgets, lowercase with dashes. Placed widgets are kept by this, so keep it across versions |
| `name` | Its name in the picker and for screen readers |
| `sizes` | Which of `small` (one cell), `wide` (two across), `tall` (two down), `large` (two by two), `extra-wide` (four across) and `extra-large` (four across, two down) it comes in, in the picker's order |
| `content(layout)` | The view for a size. It gets the whole widget apart from 20 pixels along each edge. `layout` has `size`, and the widget's `width` and `height` in pixels |
| `onShownChanged(shown)` | Its widgets started showing, or the last one stopped: none are placed or in the picker, the desktop is covered or behind something full screen, or the display is off. Follow what they show only while it's on |
| `menu` | Entries for its right-click menu on the desktop, after Roof's own |

The widget has `update(changes)`, `refresh()` to ask for `content` again when what it shows changed, and `dispose()`, which takes it off the desktop. Buttons, switches and sliders in it work as they do in a pop-up; the copies in the picker show without reacting.

```js
const timer = ext.widgets.add({
  key: 'timer',
  name: 'Timer',
  sizes: ['small', 'wide'],
  content: ({ size }) => ({ type: 'column', align: 'center', children: [
    { type: 'ring', value: done(), size: size === 'small' ? 72 : 88, text: left() },
    { type: 'button', label: 'Start', style: 'primary', small: true, onActivate: start },
  ] }),
  onShownChanged: shown => shown ? follow() : stop(),
});
```

## calendar

`calendar.events(start, end)` resolves to the events of the calendars people show, from their accounts, subscriptions and other extensions, that overlap `start` to `end`, soonest first. Each repeat of a repeating event is an event of its own. An event has `id`, `calendarId`, `title`, `start` and `end` in milliseconds since 1970, `allDay`, `color`, and `location` and `joinUrl` when it has them. `calendar.calendars()` resolves to `{ id, title, color, writable }` for each, and `calendar.onChanged(changed)` says when calendars or events change.

`calendar.provide({ title, color, events })` shows a calendar of the extension's own beside them, in the notification center and to other extensions, until it's disposed or the extension is turned off. Its events are `{ id, title, start, end, allDay?, location?, joinUrl? }`, each repeat its own, with `id` unique within the calendar. `update(changes)` changes the title, the color or the events, which replace the ones shown before.

```ts
const own = ext.calendar.provide({ title: ext.t('matches'), color: '#f5a524', events: upcoming() });
matches.onChanged(() => own.update({ events: upcoming() }));
```

## helper

`helper.start(args?)` starts the program `[helper]` names, in the extension's folder and with `LUFT_EXTENSION_DIR` set to it. The process has `running`, `write(line)` to its standard input, `onLine(received)` for lines it prints, `onExit(exited)`, `close()` to close its input so it can finish, and `dispose()` to stop it. Roof stops it when the extension is turned off, and Settings counts what it uses.

## location, weather, media

| Member | Is |
| --- | --- |
| `location.current()` | Resolves to `{ latitude, longitude, accuracy }` to about a city, or `null` while location services are off |
| `location.onChanged(changed)` | The computer moved to another city, checked about every ten minutes while someone listens |
| `weather.current()` | Resolves to `{ condition, temperature, precipitation, wind, daytime, sunrise, sunset, nextSunrise, season, time, hours, days }` for where the computer is, or `null` |
| `weather.onChanged(changed)` | A new report about every half hour |
| `media.player` | What the media keys would control, or `null` |
| `media.players` | Every player there is |
| `media.onChanged(changed)` | A player came or went, what it plays changed, it jumped within a track, or artwork arrived |
| `media.output` | The sound output: `volume` and `muted` to read and set, `devices` with `id`, `name`, `detail` and `active`, `choose(id)`, and `onChanged(changed)` |

A player has `id`, `app`, `appName`, `title`, `artist`, `album`, `artwork` (a file views can show, or `null` until it's fetched), `playing`, `length` in seconds, `canGoNext`, `canGoPrevious`, `canSeek`, `position()` resolving to seconds, `seek(seconds)`, `playPause()`, `next()`, `previous()` and `raise()`.

`condition` is `clear`, `clouds`, `fog`, `drizzle`, `rain`, `snow` or `storm`, in degrees Celsius, millimetres and kilometres an hour. `sunrise` and `sunset` are today's there and `nextSunrise` tomorrow's, in milliseconds since 1970, `hours` the coming hours from the one the report was made in, each with `time`, `condition`, `temperature` and `daytime`, `days` the week from today, each with `time`, `condition`, `high` and `low`, today's for the rest of the day, and `season` is `spring`, `summer`, `autumn` or `winter` by the date and the side of the equator. Weather is asked of Luft's own site, luft.computer, which gets the forecast from the [Norwegian Meteorological Institute](https://api.met.no) (CC BY 4.0). All that's sent is the position rounded to a tenth of a degree, about ten kilometres: no account, no identifier and no cookies, and the site keeps no record of who asked.

## Icons

Wherever an icon goes, give a symbolic icon name such as `weather-showers-symbolic`, or the path of an SVG in the extension's folder. Symbolic names are drawn from Mochi, Luft's own icon theme, and fall back to Adwaita for the few it doesn't have.

## Versions

This is version 1. It grows while Luft is young, without taking anything away, so extensions written for it keep running. A later, incompatible version would get a page of its own.
