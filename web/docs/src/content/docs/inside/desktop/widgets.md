---
title: Widgets
description: How Kestrel draws widgets on the desktop, keeps them idle when nobody sees them, edits them, and shares them with the lock screen and extensions.
sidebar:
  order: 7.25
---

Widgets live in Kestrel, in `kestrel/ui/src/desktop/widgets`. Their placements are in `com.lantharos.kestrel.widgets`, and [Widgets](/desktop/widgets/) says how to use them.

| Folder | Holds |
| --- | --- |
| `core` | What any host needs: kinds, sizes, the frame a widget sits on, `Pace`, `follow`, shared tickers and `renderWidget` |
| `kinds` | The built-in widgets, by category |
| `catalog` | `widgetCatalog`, the built-in kinds and those extensions add |
| `desktop` | The layer, the grid per display, the store and `DesktopWidgets`, which ties them to the desktop |
| `edit` | Edit mode: the overlay, dragging and resizing, the picker and the options |

`index.ts` is everything outside the desktop may use, and nothing in it depends on the desktop.

## Kinds

A `WidgetKind` has an `id`, a name and category, the `sizes` it comes in, `defaults` for its options, optional `options` fields for the options dialog, which also offers glass or plain for widgets on a tile, and `menu` entries, its `ground` (a `tile` that follows glass or plain, an edge-to-edge `picture`, or `paper`), and `create(context)`, which returns an actor. The context brings the size in pixels, the options, the `Pace`, whether it's a `preview`, `save(options)` for what the widget changes itself, such as a note's text, and `add(kind, options)` to place another next to it.

Sizes span cells of 168 pixels with a gap between them: `small` one, `wide` two across, `tall` two down, `large` two by two, `extra-wide` four across and `extra-large` four across and two down. `pixelsOf` turns a size into pixels at the nominal 16 pixel gap, for the library and the lock screen, and `sizeOfSpan` back. A kind lays each of its sizes out on its own and shows more the more room it has, rather than stretching one layout: a wide weather widget adds the coming hours, a large one the days, a large storage widget what takes the room. Dragging the corner picks the kind's size nearest to the cells the pointer stretches over. Clocks, temperatures and other figures sit in a `Fit`, which lays them out at their natural size and shrinks them to the width they get, so they're never cut off; `widgets:sizes` renders every kind at every size, one screenshot per kind, and fails on any text cut short.

## Pace and power

Every place that shows widgets owns a `Pace` per display: whether its widgets are seen, and whether power saver is on. A widget never follows anything on its own. It hands `follow(actor, pace, sources, update)` the sources it reads, such as a minute ticker, the weather, the calendar or UPower, and `follow` subscribes to them only while the pace is active, catching up at once when it becomes active again. `follow` returns the first update settled, and a kind whose update loads something, such as a photo or the free space on the disk, passes that to `firstContent`, so the desktop can wait for it before it first shows. Tickers are shared, wake on the minute or second boundary, and fire on clock jumps, so a desk of clocks costs one timer.

Some things have no signal to follow. The network widget reads the connection's byte counters from `/sys/class/net` every two seconds, or every ten with power saver on, in one sampler shared by every network widget, which stops when the last one stops following it; the connection itself comes from NetworkManager's signals. What it used today is counted from where the counters stood when the day began, kept in `~/.local/state/kestrel/network-today.json`. Storage measures the apps and the folders in the home folder with one `du` at most once an hour, out of process, and other drives come from GIO's volume monitor.

On the desktop a pace is active while the display is on and its wallpaper shows: not behind a full-screen window, not with the desktop covered by windows, and not in all windows or on a board. The picker keeps its own pace active while it's open. Power saver keeps paces active but `pace.saving` hides second hands. An idle desktop with widgets paints no more often than one without them.

## The layer

The layer is one actor stacked right over the wallpaper with `stackOverWallpaper`, under the desktop icons and every window. Each widget is a fixed-size actor placed with `set_position`, so changing one never lays out the rest. A placement that didn't change keeps its actor; a moved one glides.

`KestrelUi.desktopWidgets()` hands the layer to the workspace switch, which clones it next to the wallpaper and the icons, so widgets slide with the wallpaper.

On plain widgets, the text sits on the wallpaper with a soft shadow. Kestrel reads the darkest and lightest colours of the wallpaper under each widget from the wallpaper's colour samples and picks dark or light ink, whichever contrasts more.

## Placement

`com.lantharos.kestrel.widgets` keeps `placed`, a JSON list of widgets with their id, kind, size, options, the display's connector, the cell they start on and their `material`, `glass` or `plain`. Changing the material only swaps the widget's tile; its content isn't drawn again. A display's grid has the same margin on all four sides of its work area: it holds as many cells as fit with at least 24 pixels of margin and 8 between them, and the room left over is shared between the margin and the gaps, across and down separately, so the gaps stay as close to 16 pixels and to each other as they can. Widgets on the desktop are drawn at the size their cells cover on that display. Widgets on a display that's gone show on the main display meanwhile, and a widget whose cells are taken moves to the nearest free ones, without changing what's kept.

Desktop icons share the work area and keep clear of the cells widgets cover. `DesktopWidgets.rects` lists them, and the icons place themselves again when it changes.

## Editing

Edit mode is a modal grab over the stage with a dim overlay and the grid's dots, and the windows on the workspace fade out until it ends. The widget layer moves into the overlay for that time and stops following window restacks, so a window opening underneath can't pull it back behind the overlay. Dragging a widget or its corner shows an outline where it would go, and only the drop writes `placed`. The picker is a glass sheet at the bottom with one scrolling list of live previews, a heading per category; a click adds a widget to the first free cells, a drag past a few pixels carries a clone to the grid.

A widget's options open in Customise's popover beside it and write each change as it's made; Customise's snapshot puts them back on **Cancel**. File choosers and anything else that needs the keyboard ask edit mode to step aside, which drops its grab until they close.

## Glass

Glass tiles blur through `blurSurface` and follow the material picked for widgets under Appearance, in `com.lantharos.kestrel.glass`. Tiles on the desktop show the frosted wallpaper rather than blurring what is behind them, since only the wallpaper belongs there: windows moving past, a workspace sliding or a screenshot can't show through them, and each costs one textured quad. While a live wallpaper plays, they blur what is behind them instead, so they move with it. An extension's wallpaper layer over a still wallpaper stacks above the widgets, so it doesn't count. Tiles on the lock screen and in the library blur what is behind them, which on the lock screen is only its still backdrop.

## The lock screen

The lock screen imports `widgetCatalog`, `renderWidget` and `Pace` from `index.ts`. `widgetCatalog.forLockScreen` lists the kinds that show nothing private and need no input. It renders them with its own `Pace`, active while the lock screen shows, and its own `material`; which widgets it shows and where is its own.

## Extensions

`ext.widgets.add` registers a kind with the id `extension-id/key`, the extension's name as its category and a `tile` ground, and removes it with the extension. Its content is a tree of the same views as pop-ups, drawn by the same renderer, so `refresh()` keeps controls that stayed in place. `onShownChanged` follows whether any of its widgets' paces is active. In a sandbox the views cross the process boundary like an element's; actions come back as calls. Widgets placed for an extension that's off stay in `placed` and come back when it's on again. The [extension API](/build/extensions/api/#widgets) has the options.
