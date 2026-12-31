---
title: Displays
description: Scaling, resolution, refresh rate, Night Light and working with several displays.
sidebar:
  order: 3
asks:
  - { ask: screen too small, to: scaling }
  - { ask: everything too big, to: scaling }
  - { ask: hidpi, to: scaling }
  - { ask: fractional scaling, to: scaling }
  - { ask: change resolution, to: resolution-and-refresh-rate }
  - { ask: 144hz, to: resolution-and-refresh-rate }
  - { ask: freesync, to: resolution-and-refresh-rate }
  - { ask: g-sync, to: resolution-and-refresh-rate }
  - { ask: portrait monitor, to: resolution-and-refresh-rate }
  - { ask: external monitor brightness, to: brightness }
  - { ask: ddc ci, to: brightness }
  - { ask: blue light filter, to: night-light }
  - { ask: night shift, to: night-light }
  - { ask: f.lux, to: night-light }
  - { ask: second monitor, to: using-more-than-one-display }
  - { ask: dual monitors, to: using-more-than-one-display }
  - { ask: external monitor, to: using-more-than-one-display }
  - { ask: projector, to: using-more-than-one-display }
  - { ask: mirror screen, to: using-more-than-one-display }
  - { ask: extend display, to: using-more-than-one-display }
---

Everything here is in Settings, under **Displays**. Changes wait in a bar at the bottom until you choose **Apply**.

After a new resolution, refresh rate, scale or orientation, or when you turn a display on or off, Luft asks on that display whether to keep it. If you can't see or read the picture, wait 20 seconds or press <kbd>Esc</kbd>, and everything goes back to how it was.

## Scaling

Luft picks a scale for each screen by itself, from its size and resolution, so text is about the same size everywhere:

| Screen | Scale |
| --- | --- |
| 13" and 14" laptops | 150% |
| 15" to 17" laptops | 125% |
| Sharper laptop panels | 167% to 225% |
| 24" to 27" monitors | 100% |

Choose another scale under **Scale**, from the steps your screen supports. Luft remembers your choice and moves windows back into view if the new scale leaves them partly off screen.

To make only text bigger, use **Text size** under [Appearance](/personalize/appearance/#text-and-fonts).

## Resolution and refresh rate

Each display has its resolution, refresh rate and orientation. **Variable refresh rate**, on displays that support it, can be on in games only or in every full-screen app.

## Brightness

Sliders change the brightness of the built-in screen and of external monitors that support DDC/CI. Hold <kbd>Shift</kbd> with the brightness keys to change only the display you're using.

On computers with a light sensor, the built-in screen follows the light around you, slowly enough that you won't notice it changing. Moving a slider or pressing a brightness key sets how bright it should be in the light you're in now, and it keeps following from there. It stops reading the sensor while the screens are off or someone else's session is in front, and picks up the current light when you come back.

## Night Light

Night Light makes colours warmer in the evening, which is easier on the eyes. It follows sunset and sunrise, or times you choose, with a warmth slider.

To skip a night, choose **Pause until tomorrow** from the arrow on the Night light tile in quick settings. It comes back the next evening, or when you turn the tile on again.

## Using more than one display

- **Arrange** displays by dragging them on the map, so the pointer moves between them where you expect. They snap to each other's edges, beside or above one another.
- **Mirror displays** shows the same picture on all of them.
- **Main display** decides where the tray, status icons and new windows go.
- <kbd>Super</kbd>+<kbd>P</kbd> switches quickly between mirroring, joining, external only and built-in only, handy when plugging into a projector.

Each display gets its own taskbar, with Start, its apps and the clock, unless you choose otherwise in the [taskbar's options](/desktop/taskbar/#options). Start, Quick settings and notifications open on the display the pointer is on.

Move a window to another display by dragging it, with <kbd>Super</kbd>+<kbd>Shift</kbd>+arrows, or with one of the **Move to display** items in the window menu. Only the main display switches [workspaces](/windows/workspaces/); windows on the others stay put. The [board](/windows/board/) uses the main display.

The login screen and the boot splash use the same arrangement as your desktop.
