---
title: Glass
description: How an app's windows and popovers get Luft's glass, and how an app asks for a material through kestrel-glass-v1.
---

Kestrel draws glass behind any app surface that asks for a blur through `ext_background_effect_v1`, in the desktop material. Luft's own apps get it through `GlassWindow`, described in [Writing a Luft app](/build/writing-apps/#glass). Apps that need more say speak `kestrel_glass_v1`.

With `kestrel_glass_v1`, an app describes a glass surface as a window, a transient surface such as a popover or menu, or a taskbar. All three follow the desktop material by default. A surface can request a specific material.

| Preference | Gets |
| --- | --- |
| `user` | The desktop material (default) |
| `luca` | Luca |
| `maris` | Maris |
| `rina` | Rina, as frosted as people chose |
| `fade_top`, `fade_right`, `fade_bottom`, `fade_left` | Untinted Luca blur, 80% at the named edge and clear at the opposite edge |

In Adler, set `glass: true` and `glassFade: "bottom"` for a blur that grows stronger toward the bottom. Leave the background clear to preserve the colours behind it. The direction applies to the whole Wayland surface.

A fixed material blurs only the wallpaper whenever people's glass does, such as while the power saver is on.

The app hears which material its glass has through the `material` event, sent when the object is created and whenever it changes. Over Maris it draws no tint of its own, since Maris already is the whole surface; over Luca it does, and a much lighter one over Rina. Apps that speak only `ext_background_effect_v1` get the desktop material. Sabine speaks the protocol for its windows; Luft's apps set it through `GlassWindow`'s `backdrop`.

## Lenses

On Rina, controls can bend the glass too. `set_lenses` gives up to 16 rectangles, each with its corners and the part of the surface it shows in, and how strongly it bends, applied on the next commit like the blur region. A lens bends what the glass shows along its own bevel, with the same pull, fringe and glint as the glass's edge, and is ignored on other materials. Adler apps mark a node with the `lens` class instead, and Adler sends its place, corners and scroll clip as the layout changes.

## Stretching panels

A panel can stretch out of its anchor as it opens. The drop and panel form a single pane of Luca, Maris or Rina. In [Adler](/build/adler/#windows-and-surfaces), use a fluid popup with a positive gap.

With the Wayland protocol, use one glass pane and leave space inside the surface between the pane and its anchor. Call `set_drop` with the edge facing the anchor, the centre along that edge in surface coordinates, the width along it and the depth out to the anchor. Progress runs from 0 to 1000 as the panel opens. To close a fully open panel, send −1000 through 0 so the drop starts at the panel and flows back into its anchor. Keep the same sign when reversing a partial motion. Send the geometry with the blur region on each commit. Set the width to zero to clear the drop.

For a menu that opens at the pointer, call `set_point_drop` with the same arguments and a final `tip` coordinate. Measure it along the same axis as the centre. The drop narrows toward that point on the far edge of the gap.

How each material is drawn, and what it costs, is in [The Vulkan compositor](/inside/desktop/vulkan-compositor/#what-apps-get).
