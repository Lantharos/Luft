---
title: Desktop icons
description: How Roof draws icons on the desktop, places them in a grid or freely, keeps up with files and drives, and moves files when they're dragged.
sidebar:
  order: 7.2
---

Desktop icons are part of [Roof](https://github.com/Lantharos/Roof). Their settings are in `com.lantharos.luft.desktop`, and [Icons on the desktop](/desktop/desktop-icons/) says how to use them.

| In Roof | Holds |
| --- | --- |
| `crates/desktop/shell/app/home` | The desktop layer of each display, the icons, their placement, selection and menus |
| `crates/system/extensions/src/ops/home` | Listing the Desktop folder, drives and network locations |
| `crates/desktop/shell/src/feeds/floor` | Copying and moving dropped and pasted files, and what a right-click menu offers |

## The layer

Every display has a layer surface below the windows, with the icons and the desktop's right-click menu on it. It's gone while the screen is locked or a board is shown.

The list holds your home folder and the trash, then what's in the Desktop folder, drives mounted in `/run/media` and network locations mounted by GVfs. Those folders are watched, and with `icons` off nothing in them is listed or watched. A file shows the symbol of its content type, or its thumbnail when the shared thumbnail cache has a valid one.

Icons are Mochi symbols. GIO reads a file's content type from the name and, when that isn't enough, the first bytes. The file then takes the first of the type's symbols that Mochi has, such as an archive box, a note or a film, and a page of text when it has none. Folders, the home folder, the trash, drives and network locations each have their own.

## Placement

Each icon takes a cell that follows the icon size, 86 × 80, 98 × 92 or 114 × 108 logical pixels. Cells under [widgets](/inside/desktop/widgets/) are skipped.

- **Grid** snaps each saved place to the nearest free cell. Items with no place fill cells column by column, on the main display first and then the next.
- **Free** leaves an item where it was put, and moves it to the nearest free cell only when it would cover another item or a widget.

Places are kept in `places` as JSON, from a display's connector and resolution to its items. A display at a resolution with no places borrows them from the same connector at another one, scaled.

## Dragging

A drag from the desktop is an ordinary file drag, so other apps take the files as they would from another app. Dropping icons elsewhere on the desktop places them there. Files from other apps are copied into the Desktop folder and set down where they were dropped.

Desktop files dropped on a folder or your home folder move into it, and on a drive or network location they're copied. Files from other apps are copied. Dropping on the trash trashes them. A name that's taken gets a number after it, and a copy or move that fails says why in a notification.
