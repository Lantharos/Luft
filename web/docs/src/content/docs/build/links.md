---
title: Opening Settings and Keys
description: The luft-settings and kestrel-keys links that open a page in Settings or Keys from another app.
---

Apps and scripts can open Settings and Keys at a specific page with a link, through `xdg-open`, a portal or a launcher. If the app is already open, the link switches its window to that page.

## Settings

| Link | Opens |
| --- | --- |
| `luft-settings:<page>` | A page: `network`, `bluetooth`, `display`, `sound`, `power`, `input`, `desktop`, `notifications`, `extensions`, `accessibility`, `apps`, `privacy`, `security`, `accounts`, `language`, `system` |
| `luft-settings:appearance` | Appearance |
| `luft-settings:network/wifi` | Wi-Fi |
| `luft-settings:network/ethernet` | Ethernet |
| `luft-settings:network/vpn` | VPN |
| `luft-settings:network/firewall` | Firewall |
| `luft-settings:network/proxy` | Proxy |
| `luft-settings:sound/custom` | Your own sounds |
| `luft-settings:input/shortcuts` | Keyboard shortcuts |
| `luft-settings:input/dictation` | Dictation |
| `luft-settings:appearance/wallpaper` | Wallpaper and collections |
| `luft-settings:appearance/colors` | Light and dark styles, accent and corners |
| `luft-settings:appearance/taskbar` | Taskbar |
| `luft-settings:appearance/taskbar/gust` | Gust |
| `luft-settings:appearance/taskbar/more` | More taskbar options |
| `luft-settings:appearance/glass` | Glass |
| `luft-settings:appearance/icons` | App icons |
| `luft-settings:appearance/desktop` | Desktop icons |
| `luft-settings:appearance/text` | Text and fonts |
| `luft-settings:appearance/cursor` | Cursor themes |
| `luft-settings:appearance/themes` | Themes |
| `luft-settings:appearance/lock` | Lock screen |
| `luft-settings:appearance/fonts` | All fonts |
| `luft-settings:appearance/cursors` | Get cursors |
| `luft-settings:security/encryption` | Device encryption |
| `luft-settings:security/keyring` | Passwords and keys |
| `luft-settings:accounts/login` | The login screen |
| `luft-settings:accounts/add` | Adding an account |
| `luft-settings:system/update-settings` | Update settings |
| `luft-settings:extensions/<id>` | One extension, such as `extensions/com.lantharos.Seasons` |
| `luft-settings:extensions/<id>/<page>` | One of an extension's own pages, such as `extensions/com.lantharos.Phosphor/windows` |

A link to a page for missing hardware, such as Bluetooth without an adapter, explains that instead.

## Keys

| Link | Opens |
| --- | --- |
| `luft-keys:` | Keys |
| `luft-keys:layout/new?from=de%2Bnodeadkeys` | A new layout starting from the given one |
| `luft-keys:layout/<name>` | One of your layouts |
| `luft-keys:view/<layout>` | Any layout, read-only, such as `luft-keys:view/us%2Bintl` |
| `luft-keys:method/new` | A new input method |
| `luft-keys:method/<name>` | One of your input methods |
