---
title: Opening Settings and Keyboards
description: The luft-settings and luft-keyboards links that open a page in Settings or Keyboards from another app.
---

Apps and scripts can open Settings and Keyboards at a specific page with a link, through `xdg-open`, a portal or a launcher. If the app is already open, the link switches its window to that page.

## Settings

| Link | Opens |
| --- | --- |
| `luft-settings:<page>` | A page: `network`, `bluetooth`, `post`, `display`, `sound`, `power`, `input`, `pen`, `printers`, `windows`, `extensions`, `accessibility`, `privacy`, `security`, `apps`, `accounts`, `language`, `system` |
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
| `luft-settings:appearance/taskbar/gust` | Start |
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
| `luft-settings:privacy/sharing` | Screen sharing |
| `luft-settings:security/encryption` | Device encryption |
| `luft-settings:security/keyring` | Passwords and keys |
| `luft-settings:security/remote-login` | Remote login |
| `luft-settings:accounts/login` | The login screen |
| `luft-settings:accounts/add` | Adding an account |
| `luft-settings:system/update-settings` | Update settings |
| `luft-settings:extensions/<id>` | One extension, such as `extensions/com.lantharos.Seasons` |
| `luft-settings:extensions/<id>/<page>` | One of an extension's own pages, such as `extensions/com.lantharos.Phosphor/windows` |

A link to a page for missing hardware, such as Bluetooth without an adapter, explains that instead.

## Keyboards

| Link | Opens |
| --- | --- |
| `luft-keyboards:` | Keyboards |
| `luft-keyboards:layout/new?from=de%2Bnodeadkeys` | A new layout starting from the given one |
| `luft-keyboards:layout/<name>` | One of your layouts |
| `luft-keyboards:view/<layout>` | Any layout, read-only, such as `luft-keyboards:view/us%2Bintl` |
| `luft-keyboards:method/new` | A new input method |
| `luft-keyboards:method/<name>` | One of your input methods |
