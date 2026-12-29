---
title: Kestrel
description: The session Kestrel runs, how it comes back from a crash and brings apps back after a restart, tandem, and the on-screen keyboard's layout files.
sidebar:
  order: 7
---

[Kestrel](/inside/desktop/vulkan-compositor/) is Luft’s Wayland compositor. Roof draws the desktop, lock screen and login screen with Adler. [Building Luft](/inside/building/#kestrel) covers running them in a window.

## The session

greetd starts `luft-greeter` on a private bus. Kestrel takes the seat and starts `roof --greeter`, which runs Monument. The login screen keeps its accessibility settings in a temporary dconf database under the greeter's runtime directory. Changing them leaves each account's settings alone.

At sign-in and on the lock screen, Monument draws the on-screen keyboard inside the lock surface and sends each tap straight to the active field. Monument reads language and kiosk settings from the public policy that Locksmith writes to `/run/luft/policy/policy.json`. After authentication, greetd starts `luft-session` as the signed-in user.

The greeter and the desktop have separate Kestrel processes. On a successful greeter exit, Kestrel asks DRM to keep the final composited login frame on each active output with `CLOSEFB`. Kestrel composites Monument itself and keeps its last frame when the lock surfaces disappear. On the [split storage layout](/inside/security/encrypting/#account-volumes), the PAM session holds an independent render node open for each active graphics card that provides one. This prevents the kernel from restoring the console when the greeter closes the last display handle. The user session takes the seat independently.

On a fresh desktop, each output waits for a background surface covering it. If the wallpaper process fails, Kestrel releases the wait after five seconds. Locking cancels the wait immediately. Restarts, kiosk sessions and setup don't wait for wallpaper. A desktop that exits cleans up its own frames normally, since another session must never inherit them.

Kestrel first tries to present a composited frame without allowing a modeset. A driver that requires a modeset can still interrupt the picture when the display configuration changes.

When setup is pending, `luft-setup.target` runs Install Luft with the wallpaper, keyboard and permission prompts. Closing Install Luft ends the setup session. Kestrel notes setup's windows in `$XDG_RUNTIME_DIR/luft/setup`, apart from the [desktop's](#bringing-apps-back), which would otherwise open Install Luft again. A normal sign-in starts `luft-session.target`. Kestrel passes the display addresses to the session, which imports them into systemd and D-Bus before launching Roof.

| Service | Role |
| --- | --- |
| `luft-session-manager` | `org.gnome.SessionManager` for apps and the shell: inhibitors, registered apps, logging out, restarting and shutting down once Kestrel has asked, idle presence, and `org.freedesktop.ScreenSaver` for players and browsers |
| `luft-settings` | Starts after the compositor and watches its health and memory pressure |
| `luft-search` | Indexes the names and text of files in your home folder for Start. Indexing runs at idle priority, searching doesn't |
| `luft-portal` | Settings, shortcuts, inhibitors, screen sharing, screenshots, remote desktop and app dialogs |
| `luft-greeter-service` | `com.lantharos.Greeter1` on the system bus, the login screen's settings |
| `luft-authenticate` | Checks lock screen passwords, fingerprints, security keys and smart cards through the `luft-unlock` PAM rules ([Security keys and smart cards](/inside/security/sign-in/)) |
| `luft-watchdog` | Restarts the computer when the GPU is stuck ([When Luft can't start](/inside/system/recovery/#hung-graphics)) |
| Roof’s `wallpaper` | Draws still and live wallpapers and publishes the desktop palette |

Kestrel uses the same input clock for Wayland idle events and session presence. The session manager follows `com.lantharos.Kestrel.Idle` on the session bus, reads the current state again when Kestrel restarts, and answers `GetSessionIdleTime` in seconds. Roof dims and blanks the displays and locks before sleep. `luft-settings` schedules sleep and its warning according to the power source and the session’s inhibitors. Activity dismisses the warning.

Roof’s child processes receive a termination signal if their supervisor exits. Calendar, the extension host and screen sharing also stop when their session bus closes.

At shutdown, registered apps get a second to answer and then 5 seconds to close. Sandboxed apps can't change the session's environment, put the computer to sleep or end the session without asking, and only the app that took an inhibitor can give it up.

Apps end with the session that started them, even when the user manager outlives it because of an SSH login, lingering or another session. Every `app-*.scope` and `app-*.service` is part of `graphical-session.target` and ordered after it, and stopping `luft-session.target` or `luft-setup.target` also stops `graphical-session.target` in the same step. So when you sign out, or Kestrel gives up after crashing, apps are asked to close first while the display is still there, get 10 seconds before they're killed, and Kestrel stops after them. Sabine’s maintenance service starts with the graphical session, once the encrypted home is available. Its shared runtime and socket follow the same session. Signing out stops them before the Wayland display goes away. The next sign-in starts a fresh runtime when the first app needs it.

`luft-search` watches folders for changes and groups nearby events into one update. It rebuilds only the affected batches of filenames. Searches already in progress keep their previous snapshot. Folders without a watch get periodic scans, less often on battery power. The shell keeps only the latest pending query and waits 120 ms before searching inside files.

`luft-search` reads text only from regular files, never through links, and can write only to its own cache. The words shown around a match come from the index, so searching never opens your files.

greetd reads `/run/greetd/config.toml`, which `luft-greeter-service --write-greetd-config` writes before each start from the image's defaults in `/usr/lib/luft-greeter/greetd.toml` and the account that signs in by itself, kept in `/var/lib/luft-greeter`. Nothing in `/etc` holds it, so updates to the defaults always arrive. To change greetd's configuration on one computer, point `greetd.service` at your own file with a drop-in. The `greetd` and `luft-unlock` PAM rules live in `/usr/lib/pam.d` for the same reason, and a file of the same name in `/etc/pam.d` takes their place.

## Crash recovery

`kestrel-wrapper` starts Kestrel and starts it again within a moment when it crashes or stops with an error. It creates the session's Wayland socket, keeps it open, and hands it to each Kestrel it starts in `WAYLAND_SOCKET_NAME` and `WAYLAND_SOCKET_FD`, so the display stays where apps connect while Kestrel is away. After three crashes within a minute it gives up, the session ends and the login screen returns. Kestrel comes back on the lock screen when the screen was locked, and the session's services keep running throughout. `luft-portal` connects again by itself, takes back the shortcuts apps had, and goes on following the input mode.

| Apps | After Kestrel crashes |
| --- | --- |
| Sabine apps, which every Luft app is | Reconnect, with their pages as they were |
| Qt 6 apps | Reconnect, since the session sets `QT_WAYLAND_RECONNECT=1` |
| GTK 3 and GTK 4 apps, Firefox, Chromium and Electron apps | Close, since they can't reconnect to a display, and open again |
| X11 apps | Close with Xwayland, which starts again, and open again |

Kestrel notes where every window is in `$XDG_RUNTIME_DIR/kestrel/DISPLAY/windows.json`. Windows of apps that reconnect within a minute come back on their workspace with their position, size and state, in their stacking order, and the one that had focus gets it back. Apps whose every process ended with Kestrel are opened again once, the way they are after an update.

## Bringing apps back

When you confirm sign-out or restart, Roof asks Kestrel to save open apps and window positions in `~/.local/state/kestrel/session/windows.json`. Kestrel leaves out window titles and process IDs, and keeps the key each app gave its windows. It reads the file once at the next sign-in.

An update restart brings the apps back. For an ordinary sign-out or restart, turn on `reopen-apps` in `com.lantharos.luft` to reopen them. Kestrel skips apps set to start automatically and places returning windows as they appear. Apps that keep what their windows show [bring that back too](/build/writing-apps/#bringing-windows-back).

## Tandem

Tandem gives an agent a workspace with its own pointer, keyboard focus and clipboard. Switch to it like any other workspace to follow along. You can keep working on your desktop while the agent uses an app there.

```sh
h=$(tandem run --wait-window -- cargo run)
tandem observe "$h"
tandem mark "$h" 24 124 100 41
tandem clear "$h"
tandem click "$h" 74 144
tandem observe "$h"
tandem finish "$h"
```

Open the PNG named by `observe` to check the result. Run `tandem inspect "$h"` for the accessible controls. Adler shares its AccessKit tree. For other apps, Tandem looks for a unique AT-SPI window with the same process and title. If no tree is available or the match is ambiguous, you get a PNG path and window details instead. `observe` always captures the window and includes available controls in `nodes`. Use `tandem activate "$h" ID` to click the current center of a clickable control.

To point something out to the agent, hold **Ctrl+Shift** and drag with the right mouse button. Hold **Ctrl+Alt** and drag with the right button to draw freehand. The next observation includes the latest rectangle in `pointed` and the line’s x,y pairs in `sketch`. Both use window picture pixels.

The screen edge glows on a workspace with a window the agent uses, on the display that shows it. It fades out when you switch to another workspace, or when the window is minimized. An agent that captures the whole screen lights up the workspace it saw. The glow pulses during activity and settles after three seconds of inactivity. With reduced motion, animations disabled or power saver on, the glow stays still and messages disappear without fading.

`tandem finish` ends an agent’s work. The glow, its pointer and the privacy indicator go away and the windows it was handed return to their workspace. Name handles to close those programs too. Over MCP, the `finish` tool closes every program that agent started, and so does disconnecting. An agent that makes no calls for five minutes lets go the same way, but its programs stay open. Permission lasts as long as before, so the agent’s next call carries on without a prompt and gets its windows back. Agents in the same program share one permission, so `finish` waits three seconds and does nothing if another one is still at work.

An agent can choose its own cursor, glow, drawing and message color with `tandem color 20C997`. Use six hexadecimal RGB digits or quote a value like `'#20C997'`. The choice lasts for the session. Run `tandem color default` to restore blue. The takeover strip keeps its system colors.

An agent can mark the window without taking focus. A drawing, a pointer message and a screen caption can appear together. Drawings last 15 seconds and messages last eight. The pointer message starts near the lower left if the pointer hasn’t moved yet. A desktop caption stays visible across workspaces and leaves keyboard focus alone. Place it with logical desktop coordinates. A window caption follows the window and takes coordinates in screenshot pixels. If there’s no room above a window, the caption moves inside.

```sh
tandem circle "$h" 24 124 124 165
tandem arrow "$h" 240 80 128 130
tandem stroke "$h" 24 174 80 171 124 174
tandem label "$h" 130 80 "Add one"
tandem move "$h" 74 144
tandem say "$h" "Here"
tandem caption "Ready to review"
tandem caption "Over here" --at 85 110
tandem caption "Counter" --window "$h" --above
tandem caption "Press Reset" --window "$h" --at 32 186
tandem clear "$h"
```

Use `tandem list "$h" --json` to choose a specific window by its `target`. Coordinates are pixels in the window picture. The picture expands to include open menus. Observe again after opening or closing a menu because the top-left corner can move. `--nested --size 1920x1200:302x189mm` sets the workspace resolution and physical size. Nested launches get separate runtime and cache directories. Use `--shared` to share profiles and running instances.

Within one control session, the agent can copy in one window and paste in another. Nested displays have separate clipboards. Agents keep separate pointers and clipboards. Desktop input actions run in sequence. An agent holding a menu or using the same Wayland client can block another agent until it releases the client.

`list --desktop` and `run --here` address your desktop and require [separate permission](/system/security/#tandem). Tandem can capture and operate covered windows without raising them. Use `focus` to bring one forward explicitly. Add `--modifiers ctrl` to `drag` to hold Ctrl while dragging.

By default, `tandem run` opens apps on the native agent workspace. Workspace access covers the calling program’s own launches and windows you explicitly hand over. Apps share desktop profiles. Use `--nested` for a separate display and session bus. Apps that reuse a running process may open an existing window. Use `tandem handoff 42` to move an existing desktop window there and `tandem return 42` to send it back. The window keeps its ID. `workspace` is true while the window is assigned to the agent workspace.

In `tandem list --json`, `independent` means the window’s Wayland client has a pointer and keyboard on the agent seat. Otherwise, a strip above the window shows when the agent is using the client’s ordinary input devices. Press **F8** to take control. The command stops and `paused` becomes true. Press **F8** again to allow new commands. Interrupted commands do not restart.

Some apps only listen to one seat, and pick the agent's because it's announced last. Kestrel gives such an app your pointer, keyboard and clipboard there, and its window counts as sharing your input devices.

Some apps request menu control on the ordinary seat even when the agent opened the menu. Kestrel protects that window from clicks until the agent closes the menu or you press **F8**. A menu on another client does not block the agent.

Each seat can have its own Wayland input method. An input method on `seat-agent` receives the agent’s composition events when the app enables text input on that seat. Apps can still share a document or caret internally.

Run `tandem mcp` as a local stdio server to give an agent the same tools. Its observe tool returns the PNG directly. Use `luft skills enable tandem` for the visual testing guide. Only connect a harness you trust. An agent that can run commands can already access your files and services.

## Recording windows

A game clipper records the game's window, not the whole screen, and shows a short note over the game while it is full screen. Kestrel offers that through standard Wayland protocols, so the same app works on other desktops that have them:

| Protocol | Version | Gives |
| --- | --- | --- |
| `ext_foreign_toplevel_list_v1` | 1 | The windows on the taskbar, each with its title, app ID and an identifier that is never reused. The app ID is the one Kestrel attributes the window to: `steam_app_<id>` for a Steam game, whatever its window calls itself, otherwise its app's ID. Windows Kestrel can't attribute keep their `WM_CLASS` or Wayland app ID |
| `ext_foreign_toplevel_image_capture_source_manager_v1` | 1 | A capture source for one of those windows |
| `ext_image_copy_capture_manager_v1` | 1 | Frames of the window copied into the app's own buffers: DMA-BUFs on the main graphics device or shared memory, in `ARGB8888` or `XRGB8888`, with the pointer drawn in when the app asks for `paint_cursors`. Frames hold only the window's own picture, without the desktop's rounded corners, outline or shadow, and for an X11 window only its client area, without the title bar Kestrel draws around it. `ready` comes once the graphics card has finished drawing the frame, so the app can read it straight away. A frame fails with `buffer_constraints` only when the buffer doesn't match the latest constraints, and with `unknown` when drawing it failed, in which case the app can try again. A session for a window that hasn't drawn anything yet sends its constraints once it has. After the first frame, a frame waits until the window changes, and while the window shows nothing it waits until there is something to show. The session stops when the window closes. Cursor sessions aren't offered |
| `zwlr_layer_shell_v1` | 5 | The overlay layer only. An overlay sits above every window, full-screen ones included, on the output it names, or else the one the pointer is on each time it is shown, placed by its anchors and margins, with its subsurfaces. It never takes keyboard focus and the pointer goes through it to the window below, whatever its keyboard interactivity or input region say. Asking for another layer, or for a popup, is a protocol error |

Sandboxed apps see none of these globals unless they may record windows: either they declared `windows = "capture"` in `[sandbox]` and the person agreed when installing, or the person allowed it when the app called `RequestAccess()` on `com.lantharos.Roof.WindowCapture`. That shows "Allow *app* to see your windows?" once. Allowing writes `yes` to the `window-capture` table of the permission store, under the app ID the sandbox gives the app, never one the app names. Declining refuses the app until it restarts. Programs outside a sandbox see the globals without asking, as they can already read the screen.

Kestrel checks the app’s permission when a client binds a global, when it starts a recording and when it asks for an overlay. A client sees new globals only in a registry it creates after the permission arrives, so an app that just got it creates a new `wl_registry`. Taking the permission away in Settings, under Privacy and security → Screen and input sharing, stops the app's recordings and keeps it from starting new ones.

While an app records a window, the taskbar shows that the screen is shared, its menu stops every recording, and Settings lists the app as recording right now. Kestrel reports recordings to Roof’s guard through `kestrel_window_recordings_v1`.


## On-screen keyboard layouts

The desktop keyboard registers as an input method at sign-in. On computers without a touchscreen it waits for touch input or for someone to enable the keyboard in Settings before loading the interface and starting the GPU renderer. Connecting a touchscreen also starts it.

Roof builds the on-screen keyboard and Monument with the same layouts from `crates/desktop/keyboard/layouts`, one JSON file per XKB layout, named `layout.json` or `layout+variant.json`. A layout the folder lacks falls back to its base layout and then to `us`. Terminals use the `-extended` files, and fields that ask for digits, numbers, phone numbers, email addresses or URLs use `digits`, `number`, `phone`, `email` and `url`. The files started from the Android keyboards in Unicode CLDR 43, the last release that published them, and are edited by hand.

Each file is an object with `levels`, plus the `locale` and `name` CLDR gave it. A level is one panel of keys: its `level` name (`default`, `shift`, `opt` or `opt+shift`), its `mode` (`default`, `latched` or `locked`), and `rows`, an array of rows, each an array of keys. A key's properties are all optional:

| Property | Value |
| --- | --- |
| `strings` | The strings it types. The first is its label unless `label` is set. Hold the key to see the rest |
| `label` | The text on the key |
| `iconName` | An icon to show in place of a label |
| `keyval` | A keysym in hexadecimal, pressed as a key instead of typing a string |
| `width`, `height` | Its size in keys and rows, in steps of 0.5; 1 when left out. Height grows downwards |
| `leftOffset` | Empty space before it, in keys, in steps of 0.5 |
| `action` | `hide`, `languageMenu`, `emoji`, `delete`, `levelSwitch` to show the level named in `level`, or `modifier` to hold `keyval` for the next key, so Ctrl then A sends Ctrl+A |
