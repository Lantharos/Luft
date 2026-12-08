---
title: Themes
description: How Settings keeps themes on disk, which settings a theme holds, and how applying, saving and sharing one works.
sidebar:
  order: 5.6
---

A theme is a saved look: a set of GSettings values that Settings writes back in one go. [Appearance](/personalize/appearance/#themes) shows how people use them. The code is in `apps/system/settings/desktop/src/panels/personalization/appearance/themes`.

## What a theme holds

`keys.rs` has the one list of settings a theme covers, grouped by schema:

| Schema | Keys |
| --- | --- |
| `org.gnome.desktop.interface` | `color-scheme`, the three font keys, `cursor-theme` |
| `org.gnome.desktop.background` | `picture-uri`, `picture-uri-dark`, `picture-options` |
| `com.lantharos.kestrel` | live wallpapers, wallpaper focus, shuffle folder and interval, dark schedule, accent, pure black, corners, the taskbar's arrangement, style, look and size, Gust's look, app icon style and tint, `theme-apps`, and the lock screen's material and layout |
| `com.lantharos.kestrel.glass` | every material, `blurs` and `rina-frost` |
| `com.lantharos.kestrel.desktop` | `icons`, `arrangement`, `sort`, `size` |

Behaviour and accessibility stay out: text size, auto-hide, which displays and workspaces show windows, badges, pinning new apps, the web search engine, tiling and see-through rules.

## On disk

```
/usr/share/luft/themes/<id>/theme.json        built in, read only
~/.local/share/luft/themes/<id>/theme.json    made, duplicated or imported
~/.local/share/luft/themes/.applied           id of the theme last applied
```

`theme.json` is a name and values by schema and key, in the same JSON shape Settings reads and writes GSettings in:

```json
{
  "name": "Concrete",
  "settings": {
    "com.lantharos.kestrel": {
      "wallpaper-shuffle": "/usr/share/backgrounds/luft/Concrete",
      "rounded-window-corners": false,
      "accent": "white"
    }
  }
}
```

A key a theme leaves out goes back to its default when the theme is applied, so the Luft theme is just `"settings": {}`. Saving writes every key.

Wallpapers, live wallpapers and shuffle folders are stored as the absolute paths or URIs they have, so a saved theme points at the same files the Wallpaper page shows and costs no space.

## Applying

Applying first checks every value against its key's type and range, so a broken theme changes nothing. Then it opens each schema, calls `delay()`, sets the keys whose value differs and resets the ones the theme leaves out that have a value of their own, then `apply()`s, so Kestrel only hears about what changed, once per schema. When a theme has a live wallpaper, its `picture-uri` for that style is left alone, both when saving and when applying: Kestrel takes a still from the video and writes it there itself, and a picture written alongside would make it drop the video. Before it writes anything, Settings captures the current values and hands them back to the page, which offers them as Undo. Importing runs the same check and refuses a theme that fails it.

The page watches the same keys and compares them with the applied theme to show when the look has changed since. While a theme shuffles, the wallpaper and its focus are left out of that comparison, and so is the light or dark style while a dark schedule is on.

## Sharing

A `.luft-theme` file is a plain tar of `theme.json` and `files/`. Exporting writes one through the file chooser portal, streaming every wallpaper, live wallpaper and the pictures of the shuffle folder into `files/` and storing them as paths relative to the archive. Wallpapers under a `backgrounds` folder of the system data directories stay absolute, since every Luft computer has them.

Importing, or opening one from Rover, unpacks it into a hidden folder next to the themes with the same limits as any other archive Luft unpacks and checks that `theme.json` reads and fits the schemas. Its `files/` then becomes a folder named after the theme in `~/Pictures/Wallpapers`, where it shows up as a wallpaper group, and the theme points there. The wallpapers belong to the wallpaper library from then on, so deleting the theme keeps them. The theme moves into place under an id made from its name. Settings registers `application/vnd.lantharos.luft-theme` for the `.luft-theme` extension.
