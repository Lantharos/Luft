---
title: Widgets
description: How Roof places, updates and edits desktop widgets, and which widgets can appear on the lock screen.
sidebar:
  order: 7.25
---

[Desktop widgets](/desktop/widgets/) are part of Roof. The extensions service keeps the catalog and placements. The shell draws the widgets, picker and options. Each display has a separate grid.

## Kinds

`crates/system/extensions/app/desktop/home/widgets.ts` registers the built-in kinds and their supported sizes. The shell's `app/home/widgets` components draw the clocks, calendar, notes, pictures and data widgets. Extension authors can register additional kinds through the [widget API](/build/extensions/api/#widgets).

## Pace and power

The shell uses display power, session state and window coverage to decide whether a widget is visible. Hidden widgets release their views and timers. The service gets a visibility change when a widget appears or disappears.

Network traffic comes from the active interface’s byte counters. NetworkManager supplies the connection name, address and link speed. The widget takes a sample every two seconds, or every ten in power saver. A per-interface baseline in the user state directory tracks usage since the start of the day or the first sample.

Storage checks space on the volume holding the home directory. Larger sizes show categories. These measurements are shared and cached for an hour. The extra-wide size includes mounted drives. The Batteries widget uses the shell's UPower feed, including changes to connected accessories.

## The layer

`crates/desktop/shell/app/extensions/widgets/desktop.tsx` creates a layer for each placed widget using the output and rectangle supplied by the service. A moving copy follows the pointer during a drag.

## Placement

`com.lantharos.luft.widgets` stores placements in `placed`. Each entry identifies a widget, display, size, grid position, material and options. The grid uses 168-pixel cells, 16 pixels apart and from the edges of the screen. Cells keep to the edge they're nearer to, so what room is spare is in the middle. A wide widget spans two columns and a large one spans two rows and columns.

The placement code in `crates/system/extensions/app/desktop/widgets/board.ts` checks which rectangles fit without overlapping other widgets. It uses the nearest free position for moves and resizes. If a display is missing, its widgets can appear on the primary display.

## Editing

The desktop menu opens the widget picker. Choosing a kind requests a preview with the selected size and display. The service checks that there is room before saving the placement. Moving a widget saves its position on drop. The widget’s menu opens its options and controls its size, background and removal.

## Glass

The **Desktop widgets** material in **Settings** → **Appearance** → **Glass** sets the default. Each widget can use a plain background instead.

## The lock screen

Monument renders up to four widgets from `lock-screen-widgets`. The list is limited to clocks, weather, sun times, moon phase and battery. Monument asks for weather data only for the weather and sun widgets. The lock screen does not load extension views or show private desktop widget content.

## Extensions

`ext.widgets.add` registers a kind under `extension-id/key`. The service requests its content using the size and dimensions of the preview or placement. The shell draws the returned view tree and routes actions back to the extension. `onShownChanged` reports when the first view becomes visible or the last one disappears. Disabling the extension removes its views while retaining the placements.
