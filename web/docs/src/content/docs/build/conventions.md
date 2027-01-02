---
title: Desktop conventions
description: How Luft apps behave like desktop apps rather than web pages, from the cursor and ellipses to selection, focus, menus and dialogs.
---

Luft's apps are written with web tools but behave like desktop apps. `@luft/ui` covers most of this by default; the rest is up to each app.

## The cursor

- The arrow is the cursor for everything you click inside an app: buttons, rows, tabs, switches, menu items and links that stay in the app.
- The pointing hand is only for what takes you out of the app you're in: a link that opens the browser, mail or another app. Put `data-leaves` on a button that does this; links to `http`, `https` and `mailto` get the hand on their own.
- The I-beam is only for text you can type in or select.
- Grab and resize cursors are for things that move or resize: split views, handles, edges.

## Labels

- A command that asks for something more before it's done ends in an ellipsis, `…`, the single character: **Save As…**, **Rename…**, **Send to a device…**, **Add Account…**.
- A command that acts at once, or opens a window that is itself the result, has none: **Save**, **Delete**, **About Rover**, **Settings**.
- A menu entry that opens a submenu has an arrow instead.
- Buttons say what they do with a verb: **Delete** rather than **OK**, **Keep** rather than **Yes**.
- Labels use sentence case and are as short as they can be.

## Selection and dragging

- Interface text, such as labels, buttons, headings and sidebars, can't be selected. Content can: a message, a file's text, a log. Mark it with `data-selectable`.
- Pictures and icons in the interface can't be dragged out like on a web page. Only what an app means to be dragged, such as files, list items and tabs, can.
- Lists select on a click and open on a double click, or Enter. Ctrl adds to a selection, Shift extends it, and Ctrl+A selects everything.

## Keyboard and focus

- Everything you can do with the pointer you can do with the keyboard.
- The focus ring shows only when you move with the keyboard.
- Enter does a dialog's default action and Escape cancels it or closes a popover.
- An app's preferences open from the gear, `settings` in Mochi, in every app.
- Every icon-only button has a tooltip that names it, along with its shortcut when it has one.
- Ctrl+F searches, Ctrl+W closes the window, Ctrl+, opens the app's settings and F2 renames, where the app has these things.
- Shortcuts work whichever keyboard layout is active. Match them against `latinKey(event)` from `@luft/ui` rather than `event.key`, which is a Greek or Cyrillic letter on those layouts.

## Windows, menus and dialogs

- The window doesn't scroll as a page and doesn't bounce at its ends. The sidebar and toolbars stay put, and only the content scrolls.
- A middle click on something that scrolls keeps scrolling it, faster the further the pointer moves away, until the next click, key or turn of the wheel. On a tab it closes the tab, and on a folder or link it opens a new one.
- Right-clicking something opens a menu of what you can do with it, never the browser's own menu.
- Dialogs put the default action on the right and Cancel to its left. A destructive action names what it destroys, and asking first is only for what can't be undone. Offering undo is better.
- Something that reveals more opens a dialog instead of expanding the page in place.
- A window comes back at the size and place it had, showing what it showed.

## Feedback

- Hover changes colour or brightness slightly. Nothing lifts, grows or casts a new shadow under the pointer, except app icons on the taskbar, which lift a little away from the screen edge.
- Pressing gives feedback at once.
- Work shorter than a second shows no spinner. Longer work shows progress where it happens, not in a page-wide overlay.
