---
title: Glass
description: How an app's windows and popovers get Luft's glass, and how an app asks for a material through kestrel-glass-v1.
---

Kestrel draws glass behind any app surface that asks for a blur through `ext_background_effect_v1`, in the material people chose for app windows. Luft's own apps get it through `GlassWindow`, described in [Writing a Luft app](/build/writing-apps/#glass). Apps that need more say speak `kestrel_glass_v1`.

`kestrel_glass_v1` gives a surface with glass a glass object. Through it, an app says whether the glass is the base of a window, a transient surface such as a popover, a menu or a palette, which follows the choice for panels and menus, or a shell's taskbar, which follows the choice for the taskbar, and can ask for a material instead of the person's choice:

| Preference | Gets |
| --- | --- |
| `user` | The material people chose for the role, the default |
| `luca` | Luca |
| `maris` | Maris |
| `rina` | Rina, as frosted as people chose |

A fixed material blurs only the wallpaper whenever people's glass does, such as while the power saver is on.

The app hears which material its glass has through the `material` event, sent when the object is created and whenever it changes. Over Maris it draws no tint of its own, since Maris already is the whole surface; over Luca it does, and a much lighter one over Rina. Apps that speak only `ext_background_effect_v1` get the person's choice for app windows. Sabine speaks the protocol for its windows; Luft's apps set it through `GlassWindow`'s `backdrop`.

## Lenses

On Rina, controls can bend the glass too. `set_lenses` gives up to 16 rectangles, each with its corners and the part of the surface it shows in, and how strongly it bends, applied on the next commit like the blur region. A lens bends what the glass shows along its own bevel, with the same pull, fringe and glint as the glass's edge, and is ignored on other materials. Adler apps mark a node with the `lens` class instead, and Adler sends its place, corners and scroll clip as the layout changes.

## Stretching panels

A panel can stretch out of its anchor as it opens. In [Adler](/build/adler/#windows-and-surfaces), use a fluid popup with a positive gap.

With the Wayland protocol, use one Rina pane and leave space inside the surface between the pane and its anchor. Call `set_drop` with the edge facing the anchor, the centre along that edge in surface coordinates, the width along it and the depth out to the anchor. Progress runs from 0 to 1000 as the panel opens. To close a fully open panel, send −1000 through 0 so the drop starts at the panel and flows back into its anchor. Keep the same sign when reversing a partial motion. Send the geometry with the blur region on each commit. Set the width to zero to clear the drop.

How each material is drawn, and what it costs, is in [The compositor](/inside/desktop/compositor/#glass).
