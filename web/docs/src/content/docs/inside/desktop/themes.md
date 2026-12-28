---
title: Themes
description: How Settings stores, applies and shares desktop themes.
sidebar:
  order: 5.6
---

A theme saves the appearance of the desktop as GSettings values. See [Appearance](/personalize/appearance/#themes) for how to use one. Settings keeps the code in `apps/system/settings/desktop/src/panels/personalization/appearance/themes`. The library reads themes from disk, and `archive.rs` imports and exports them.

## What a theme holds

`LOOK` in `keys.rs` lists the keys a theme covers, grouped by schema.

| Schema | Keys |
| --- | --- |
| `org.gnome.desktop.interface` | `color-scheme`, the three font keys, `cursor-theme` |
| `org.gnome.desktop.background` | `picture-uri`, `picture-uri-dark`, `picture-options` |
| `com.lantharos.luft` | live wallpapers, wallpaper focus, shuffle folder and interval, dark schedule, accent, pure black, corners, the taskbar's arrangement, Start's look, app icon style and tint, `theme-apps`, and the lock screen's material and layout |
| `com.lantharos.luft.taskbar.<edge>`, for `bottom`, `left`, `top` and `right` | `shape`, `look` and `size` of the bar on that edge |
| `com.lantharos.luft.glass` | every material, `blurs`, `rina-frost` and `rina-window-frost` |
| `com.lantharos.luft.desktop` | `icons`, `arrangement`, `sort`, `size` |

Text size, auto-hide, workspace and display filters, badges, pinning new apps, the search engine, tiling and see-through rules stay with the user.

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
    "com.lantharos.luft": {
      "wallpaper-shuffle": "/usr/share/backgrounds/luft/Concrete",
      "rounded-window-corners": false,
      "accent": "white"
    }
  }
}
```

A key left out of a theme goes back to its default when the theme is applied. The Luft theme has an empty `settings` object.

The wallpaper and shuffle entries point to files by path or URI. Saving a theme leaves the originals in place.

## Applying

Settings validates the types, ranges and write permissions of the changes before applying them. It delays writes on each schema, changes only the keys that differ and resets keys left out of the theme. Each schema then receives one `apply()`. For a live wallpaper, Roof supplies the still picture. Settings leaves `picture-uri` for that style alone when saving and applying a theme.

The **Undo** action restores the previous settings and the previous theme ID. The library compares the current appearance against the theme named in `.applied`, ignoring changes caused by wallpaper shuffle and the dark schedule. If a user theme differs, Settings offers **Update theme**.

## Sharing

A `.luft-theme` file is a tar archive containing `theme.json` and, when needed, a `files/` directory. Export streams each user wallpaper or video into the archive once. For a shuffle folder, it includes supported pictures and videos. The references become relative paths inside the archive. Installed backgrounds in the system data directories keep their original paths.

Settings handles `application/vnd.lantharos.luft-theme`. Opening a file in Rover asks before installing. The **Import** button opens the file chooser. Either route adds the theme to the library and leaves the current look in place until the user selects the theme.

The importer unpacks into a private staging directory with limits of 4 GiB and 10,000 entries. It checks the name, allowed schemas and keys, value types and ranges, and media references. A theme can refer to its packaged media and to installed backgrounds.

The importer moves the media to a new folder under `~/Pictures/Wallpapers` and rewrites the references. The directory becomes a wallpaper collection. Deleting the theme keeps that collection. Finally, Settings installs the theme under an unused ID derived from its name.
