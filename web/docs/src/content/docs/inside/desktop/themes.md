---
title: Themes
description: How Customise keeps themes on disk, which settings a theme holds, and how applying, saving and sharing one works.
sidebar:
  order: 5.6
---

A theme is a saved look: a set of GSettings values that Customise writes back in one go. [Appearance](/personalize/appearance/#themes) shows how people use them. The code is in `kestrel/ui/src/desktop/customise/themes`: `store.ts` keeps themes on disk, and `archive.ts` and `tar.ts` export and import them.

## What a theme holds

`LOOK` in `kestrel/ui/src/desktop/customise/look/settings.ts` is the one list of settings a theme covers, grouped by schema:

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

`theme.json` is a name and values by schema and key:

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

Wallpapers, live wallpapers and shuffle folders are stored as the absolute paths or URIs they have, so a saved theme points at the same files the wallpaper choices show and costs no space.

## Applying

Applying opens each schema, calls `delay()`, sets the keys whose value differs and resets the ones the theme leaves out that have a value of their own, then `apply()`s, so Kestrel only hears about what changed, once per schema. When a theme has a live wallpaper, its `picture-uri` for that style is left alone, both when saving and when applying: Kestrel takes a still from the video and writes it there itself, and a picture written alongside would make it drop the video. Customise takes a snapshot of everything it can change when it opens, so **Cancel** puts back a theme applied while it was open too. `.applied` remembers the theme last applied, and Customise compares its values with the current ones to offer **Update** once the look has changed since.

## Sharing

A `.luft-theme` file is a plain tar of `theme.json` and `files/`. Exporting writes one through the file chooser portal, streaming every wallpaper, live wallpaper and the pictures of the shuffle folder into `files/` and storing them as paths relative to the archive. Wallpapers under a `backgrounds` folder of the system data directories stay absolute, since every Luft computer has them.

Importing unpacks it into a hidden folder next to the themes, refusing archives that are too large or hold too many files and leaving out anything but `theme.json` and the files in `files/`, and checks that `theme.json` has a name and that every value fits its key's range. Its `files/` then becomes a folder named after the theme in `~/Pictures/Wallpapers`, where it shows up as a wallpaper group, and the theme points there. The wallpapers belong to the wallpaper library from then on, so deleting the theme keeps them. The theme moves into place under an id made from its name. Settings registers `application/vnd.lantharos.luft-theme` for the `.luft-theme` extension and only forwards a file opened from Rover to `ImportTheme` on `com.lantharos.Kestrel.Appearance`, which imports and applies it in Customise's **Themes**.
