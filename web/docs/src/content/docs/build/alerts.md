---
title: Alerts
description: How an app asks Kestrel to draw an alert over one of its windows or on its own, through kestrel-alert-v1.
---

An app that needs a quick answer, such as whether to save before closing or what to name a folder, can ask Kestrel to draw the alert instead of building a dialog of its own. Kestrel draws it in its own style, in the light or dark scheme, and handles the keyboard, focus and screen readers, so every app's alerts look and behave alike.

An alert that belongs to a window slides out from under that window's titlebar as a sheet, in the titlebar's own colour. The rest of the window dims and takes no clicks or keys until the alert is answered, while the titlebar still moves it and the app's other windows keep working. The sheet moves, minimizes and closes with its window. An alert without a window opens in the middle of the screen, and the app gets a taskbar button that brings it back.

Alerts go through the `kestrel-alert-v1` Wayland protocol, which sandboxed apps can use too. Its definition is `protocols/kestrel-alert-v1.xml` in [Kestrel](https://github.com/Lantharos/Kestrel).

## Asking

Bind `kestrel_alert_manager_v1` from the registry and call `get_alert`, passing the `xdg_toplevel` the alert belongs to, or null for one of its own. Describe the alert, then `show` it:

```
alert = manager.get_alert(toplevel)
alert.set_title("Save changes to “Garden plan”?")
alert.set_message("Your changes will be lost if you don’t save them.")
alert.add_button("Don’t Save", destructive)
alert.add_button("Cancel", cancel)
alert.add_button("Save", default)
alert.show()
```

Nothing appears until `show`, and nothing can change after it. Kestrel answers with exactly one event:

- `chosen(index, field)` names the button by its position, counting from 0 in the order the buttons were added, with the field's text, or an empty string when there is no field.
- `cancelled` when the alert went away without a button: Escape on an alert with no cancel button, or its window closing.

An alert whose window has closed, or hasn't appeared yet, by the time it is shown opens on its own instead.

Destroy the alert once it has answered. Destroying it earlier takes it off the screen without an event.

## What an alert holds

- **A title**, a short sentence or question, and **a message** under it, both optional.
- **One to six buttons**, in the order you add them, side by side up to three and stacked from four. Each has a role. `default` is the one Enter chooses, drawn in the accent colour. `cancel` is the one Escape chooses. `destructive` reads as a warning in red and is never the highlighted choice, so pair it with a safe default. `normal` is everything else. An alert has at most one `default` and one `cancel`.
- **A field**, with `set_field(text, placeholder)`, for alerts that ask for a name or a short value. It starts with your text selected, Enter in it chooses the default button, and what was typed comes back with `chosen`.
- **Details**, with `set_details(text)`, for logs or error output. They sit closed under a Details toggle and open as scrollable, selectable monospace text.

The title, button labels and the placeholder can be up to 512 bytes long, and the message, the field's text and the details up to 3552 bytes. Longer ones are cut and end in “…”, so show a long log in a window of your own.

## Sheets and titlebars

When Kestrel draws a window's titlebar, the sheet starts under it in its colour. A window that draws its own titlebar says where it ends with `set_titlebar_height`, measured down from the top of its window geometry, and Kestrel takes the sheet's colour from the middle of that strip. Without it, the sheet starts at the top of the window and takes its colour from there. The titlebar strip is never dimmed.

A window has one sheet at a time. Alerts shown while one is up wait their turn and open as each is answered, and the same goes for an app's alerts without a window. If a window closes while it has a sheet or alerts waiting, each of them sends `cancelled`.

## Keyboard and screen readers

The field has focus first, or the default button when there is no field, or else the first button. Tab and the arrow keys move between the buttons, and a focus ring shows only once the keyboard has been used. Enter chooses the default button, or the focused one, and Escape the cancel button. Focus stays on the sheet whenever its window is focused, and goes back to it when you return to the window. Screen readers announce the alert as an alert, with its title and message.

## Errors

A client that breaks the protocol is disconnected with one of these errors:

| Error | When |
| --- | --- |
| `already_shown` | Any request but `destroy` after `show` |
| `no_buttons` | `show` with no buttons |
| `too_many_buttons` | A seventh button |
| `duplicate_role` | A second `default` or `cancel` button |
| `invalid_role` | A role that isn't in the enum |

The alerts check in `kestrel/tools/checks/windows/alerts.ts` drives every request through a small client in `kestrel/tools/fixtures/clients/wayland/alertClient.py`, which is a short example of the wire protocol.
