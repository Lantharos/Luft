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

The app hears which material its glass has through the `material` event, sent when the object is created and whenever it changes. Over Maris it draws no tint of its own, since Maris already is the whole surface; over Luca it does, and a much lighter one over Rina. Apps that speak only `ext_background_effect_v1` get the person's choice for app windows. Sabine speaks the protocol for its windows; Luft's apps set it through `GlassWindow`'s `backdrop`.

How each material is drawn, and what it costs, is in [The compositor](/inside/desktop/compositor/#glass).
