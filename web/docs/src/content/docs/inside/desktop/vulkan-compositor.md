---
title: The Vulkan compositor
description: Kestrel's own compositor in Rust and Vulkan, the Roof shell on top of it, what both give apps and the shell, and its screenshot and screencast helper.
sidebar:
  order: 7.6
---

Kestrel's own compositor, in [Lantharos/Kestrel](https://github.com/Lantharos/Kestrel), is written in Rust, draws everything with Vulkan and speaks Wayland to apps and to the shell. The shell on top of it is [Roof](https://github.com/Lantharos/Roof), built with [Adler](/build/adler/).

## Running it

Inside another Wayland desktop Kestrel runs as a window, which is how it's developed:

```sh
cargo run -- gtk3-widget-factory
```

Started from a text console, it takes over the displays, keyboard, mouse and touchpad of the seat through logind or seatd:

```sh
kestrel roof
```

Kestrel picks the window when `WAYLAND_DISPLAY` is set and the console otherwise, and `--nested` or `--native` before the command picks one. `KESTREL_NESTED_OUTPUTS` opens that many windows as separate outputs. `--headless --virtual-monitor 1280x800` runs it on one hidden display of that size instead, with neither a window nor the console, and only there does it offer `zwlr_virtual_pointer_v1`, so test clients can move the pointer and press its buttons. Either way it listens on the next free `wayland-N` socket, starts the command given to it there, and ends when that command does.

`--headless --virtual-monitor 1280x800` runs on one display that nobody sees, drawn on the GPU and refreshed 60 times a second, for tests and for windows opened out of sight. The pointer is only drawn into captures. `--wayland-display <name>` picks the socket's name instead of the next free one. `--tandem` starts `/usr/libexec/roof/tandem` as the command, or the one in `ROOF_BUILDDIR`, for the nested workspace of `tandem run`.

On the console, `KESTREL_LOG_PLANES=1` makes Kestrel log what each display's planes show whenever that changes: its mode, whether the primary plane shows the composited picture or a window's own buffer, how many overlay planes are in use, the cursor plane and whether the refresh is variable. It also logs which display's cursor plane the pointer is on each time that changes, how each display's colour is corrected (through its gamma ramp, colour matrix or a shader, the white point, and whether its colour profile calibrates it), and when a display goes to sleep.

Roof builds against Adler checked out beside it, and `tools/link.sh` names its parts after a build:

```sh
tools/link.sh
KESTREL_LUFT_APPS=$PWD/target/debug PATH=$PWD/target/debug:$PATH kestrel sh -c "roof & gtk3-widget-factory"
```

## Measuring frames

Set `KESTREL_PROFILE` to a new file before starting Kestrel. A clean exit writes a JSON report with timings by output and refresh rate, counts of GPU submissions and direct scanout frames, and peak memory allocated through Vulkan by the compositor. The report excludes memory other programs allocate.

To run a 180-frame workload in the Kestrel checkout on a computer with a supported GPU, use a private session bus and a virtual display.

```sh
cargo build --release --locked -p kestrel --bin kestrel --example frames
report="$(mktemp -d)/frames.json"
KESTREL_PROFILE="$report" dbus-run-session -- target/release/kestrel \
  --headless --virtual-monitor 1280x800 -- "$PWD/target/release/examples/frames"
python3 tools/budget.py "$report" --gpu-mib 64 --min-frames 180 --max-submissions 190
```

The check compares the 95th percentile with each display’s refresh period. It allows one period for dispatch, two from dispatch to frame callback and three from input to frame callback. Input timing starts with the first event while the display needs a frame. It includes time spent waiting for a render target and ends at the frame callback. It excludes application processing and the panel’s response time. For an interactive run, use `--require-input` to fail if input samples are missing. Choose memory and submission limits for the workload and resolution.

## Displays and input

Kestrel keeps up to eight separate changed areas per output and remembers eight frames of changes. When a buffer comes back, Kestrel repaints the changes since that buffer last appeared. It includes the space needed to sample glass and effects. If every buffer is busy, a release wakes the output while input and the other screens keep running.

The scene is put together once per frame, however many pointer events and commits came in since the last one. If the GPU is still busy with earlier frames, the next one starts when it's done, and input and apps carry on in the meantime.

Each output keeps up to 16 MiB of unused filter images for up to eight frames. Kestrel releases the images once the GPU finishes using them.

Kestrel reads saved preferences from dconf. For settings you haven’t changed or have reset, it uses the installed schema defaults, including Luft’s desktop overrides. That keeps window glass in the same colour scheme as apps on first sign-in.

- Kestrel drives one graphics card: the one a display is connected to when it starts, and among several of those the one the firmware started with. Displays on another card stay dark.
- Every connected display gets its own output, placed left to right, at its preferred resolution's highest refresh rate and a default scale picked from its size and pixel density. A panel mounted sideways starts turned upright. Displays plugged in or removed later come and go while Kestrel runs, and one whose link failed is set up again. Windows on a removed display move to one that's left, and go back to where they were when it returns, unless they were moved or arranged differently in between. A panel that didn't ask for a certain display moves to another one too, or waits for the next one when none is left.
- The following are remembered for each set of connected displays, and come back when that set does:
  - arrangements, modes, custom modes and scales
  - rotations
  - displays turned off
  - variable refresh, set through `wlr-output-management`

  New settings are saved, and the app that asked hears they worked, once every display has shown a picture with them. If one refuses, or takes longer than five seconds, all of them go back to how they were.
- When a display refuses a mode, Kestrel goes back to the one it had, or tries the next best. It leaves that mode alone until a display is plugged in or removed or somebody picks it again. A display that takes no mode at all stays off while the others keep running. When that leaves none on, Kestrel tries them again each time the displays wake or the session comes back.
- A cursor, colour correction or overlay plane the display refuses is drawn into the picture instead. When the display is only busy, Kestrel sends the same picture again after a few milliseconds.
- Kestrel and Adler prefer hardware rendering on the display’s GPU. When Venus omits the DRM device identity, they match the display to the guest’s virtio GPU only if there is one such GPU and one matching render node. When Venus shares buffers with Virgl, Kestrel offers EGL clients only the formats both can share. This lets clients keep ten-bit colour by choosing a supported channel order.
- On a computer whose graphics card has no usable Vulkan driver, such as a virtual machine without 3D graphics, Kestrel and Adler draw on the processor with Mesa's Lavapipe. Kestrel then draws straight into the display driver's own buffers and tells the display which part changed. The graphics card always goes first, and Kestrel names the one it uses in its log. `VK_DRIVER_FILES` picks another driver for a test.
- Kestrel draws directly into a display buffer when its layout supports rendering. If the display can only show a layout the GPU can copy into, Kestrel keeps a render image for that display and copies the changed region on the GPU. On NVIDIA graphics the display reads a buffer as one unbroken stretch of memory, so Kestrel gets its display buffers from GBM, which keeps each one in a single piece however full the card is.
- Only what changed is drawn, and each display shows its next frame on its own refresh. Kestrel leaves out windows, glass and wallpaper that something opaque covers, and a window behind one with rounded corners unless it shows in a corner. A window with see-through pixels counts where its opaque region says so.
- A surface nobody can see leaves its display. Commits it holds back with `wp_fifo_v1` or `wp_commit_timing_v1` still go through, ten times a second, and its frame callbacks wait until it shows again.
- Shared memory is uploaded only where a commit says it changed. Kestrel maps pools sealed with `F_SEAL_SHRINK` and reads the changed rows of others from their file, so an app that shrinks its file can't take the desktop down.
- While the picture keeps changing, Kestrel starts drawing as close to the next refresh as the time recent frames took allows, so what apps draw and where the pointer moves until then is still included. Fullscreen windows that go straight to the screen, and displays whose refresh is variable, show each frame at once. When a frame misses its refresh, apps hear about that refresh anyway and keep their pace.
- A fullscreen window can go straight to the screen when its buffer is opaque across the display and needs no compositing effects. It covers the taskbar on its display, also while the focus is on another one. Other windows that nothing covers go on overlay planes when a test commit accepts them, also with glass that draws from the wallpaper elsewhere on the display. While they qualify, their dmabuf feedback offers the plane's formats. A fullscreen window that asks through `wp_tearing_control_v1` shows each frame at once instead of at the next refresh, on graphics cards that allow it. On NVIDIA graphics, Luft's build of the driver refuses a window's buffer that is split across memory, and Kestrel draws that window into the picture instead.
- The pointer is drawn on the cursor plane, in the `cursor-theme` and `cursor-size` from `org.gnome.desktop.interface` or from the app's own cursor surface, picked for each display's scale. It follows those keys as soon as they change, and animated pointers play while they're on screen. It goes into the picture when there's no cursor plane, the cursor doesn't fit, or it's enlarged.
- Shaking the pointer enlarges it for a moment while `shake-to-find-pointer` in `com.lantharos.luft` is on, and so does tapping Left Ctrl while `locate-pointer` is on. It eases up over 200 ms to 4× its size, at most 128 pixels and at least 1.5×, holds for 600 ms after the last shake or tap and eases back over 400 ms, without easing when animations are off. App cursors grow with it.
- Each display's colour profile from colord applies as soon as it's picked, through the display's gamma ramp. Night light warms the white point on top of it, through the gamma ramp, the colour matrix when there's no profile, or a shader when the display has neither, in which case the pointer goes into the picture.
- Turning the displays off puts them to sleep and stops drawing. Pressing a key or button, moving the pointer, scrolling or touching wakes them, and so does switching back to the session from another one.
- When the GPU resets, Kestrel starts over on a new device and every window stays where it was. Extensions send their shaders and pictures again.
- When graphics memory runs out, the session keeps running. Glass turns into a flat colour, windows skip the animations that need a picture of them, and a window whose new picture doesn't fit keeps its last one. All of it comes back once there is room again.
- Mouse settings control the primary button, speed, acceleration and natural scrolling. Touchpads follow the enable switch, speed, tap and drag, click method, scrolling direction, speed and method, and typing suppression. Changes apply to connected devices and to ones plugged in later.
- Hover click and simulated secondary click run on the seat. Moving beyond the threshold cancels a hold so the same button can still drag.
- Super + Ctrl + Shift + B tries a different display mode and switches back. Kestrel remembers HDMI outputs that need this after wake.
- Keyboard repeat follows the delay and interval in Settings. Apps receive the rate in repeats per second, or zero when repeat is off. A nested session takes its repeat settings from the host.
- Touchscreens touch the window under the finger, on the built-in display when there is one.
- Keys follow the layouts, model and layout options picked in Settings, and change as soon as those do. Num Lock and Caps Lock stay as they were when the layouts change, and `numlock-state` in `org.gnome.desktop.peripherals.keyboard`, when it's set, turns Num Lock on or off.
  - Kestrel watches `~/.config/xkb/symbols`, so saving a custom layout that's in use changes the keys right away.
  - The shell switches layouts and IBus input methods through `kestrel_input_sources_v1`.
  - While the screen is locked or a password field has the focus, only layouts are offered.
  - Nested, Kestrel reads the keys itself, so layouts switch there too.
  - A layout that doesn't compile is left out and noted in the journal. With none left, keys follow `us`.
- Ctrl+Alt+F1 to F12 switch consoles. Kestrel gives up its devices as the console changes and takes them back.
- With `terminate:ctrl_alt_bksp` among the layout options, Ctrl+Alt+Backspace ends Kestrel at once.
- Variable refresh follows a fullscreen game, unless the window says it shows a photo or video. A window counts as a game when either:
  - it says so through `wp_content_type_v1`, or
  - Steam, Lutris or Heroic started it, or its desktop entry lists it under games.

  Settings can make it follow every fullscreen window instead.

## Palm rejection

libinput ignores a pen's touchscreen while the pen is near it, but the pens of most 2-in-1s only count as near while almost touching the glass. They leave whenever they lift between strokes, and the hand landing a moment later would tap whatever is under it. So the input thread keeps a short pen session for touches on the pen's own screen:

| Since the pen left | A touch that starts... | Is |
| --- | --- | --- |
| Under 1.5 s, or the pen is near | where the side of the hand rests | Held 80 ms, then dropped unless a second finger joins it |
| Under 1.5 s | within 20 mm of that area | Held up to 150 ms, then let through as a tap, a drag or a still press, or dropped while it creeps |
| 1.5 s to 4.5 s | where the side of the hand rests | Held 450 ms, then let through unless the pen came back |
| Any time in the session | 10 to 70 mm from a held touch, within 80 ms of it | Held with it up to 500 ms, and both let through once both move 6 mm, so a pan or pinch works right after a stroke |
| Any time in the session | otherwise within 50 mm of another touch the filter is holding or dropped | Dropped, along with any held touch near it |
| After 4.5 s, on another screen, or anywhere else | | Let through at once |

The area runs from 50 mm behind the tip to 140 mm ahead of it, and from 45 mm above it to 95 mm below, ahead meaning towards the writing hand's side, which `hand` in `com.lantharos.luft.pen` sets.

## What apps get

- Surfaces with shared-memory and dmabuf buffers, explicit and implicit sync, subsurfaces, viewports, fractional scale, buffer transforms and content types.
  - A window and its synchronized subsurfaces appear in the same frame, once the GPU has finished drawing all of them.
  - A buffer that a newer one replaces before it is shown goes straight back to the app.
  - Dmabufs stored bottom row first show upright when the app sets `y_invert`. Interlaced ones are refused.
  - Video in NV12, in dmabufs and in shared memory, turns into RGB while it's drawn. `wp_color_representation_manager_v1` says which matrix, range and chroma position it uses: BT.601, BT.709 or BT.2020, limited or full. Without it, pictures under 720 lines count as BT.601 and taller ones as BT.709, both in limited range. Kestrel gives the graphics driver each plane of an NV12 dmabuf as a picture of its own. Without a tiled layout, the picture with the colours covers the buffer from its first byte and Kestrel draws only the part that holds them, so the colours may start anywhere in a memory page.
  - Kestrel checks a dmabuf's planes, rows and size before it hands them to the graphics driver, and refuses one that holds less than its picture needs. On NVIDIA graphics it also refuses a picture that starts inside a 64 KiB memory page.
- xdg-shell windows and popups. Popups keep 8px from the edges of the display their anchor is on and from the taskbar, and move in step with the frame that resizes them. Reactive ones are placed again when their window or display changes. The click that dismisses a popup goes no further. A popup can take the keyboard when it answers its app's latest key press, click, tap or shortcut, or when its app is under the pointer or has the focus.
- Dialogs shown by another program, such as the file chooser, sit over the app's window through `zxdg_exporter_v2` and `zxdg_importer_v2`. When the app's window closes, the dialog's program is told and the dialog stays open on its own.
- Pointer, keyboard, touch, and touchpad swipes, pinches and holds. Also cursor shapes, pointer locking, confining, relative motion and warping, and whether scrolling is reversed.
- Pens on drawing tablets and screens through `zwp_tablet_v2`, with pressure, tilt and the eraser end. Tablet pads send buttons, rings and strips. Apps without it get the pen as a pointer, its tip as the left button.
- Up to 1 MiB of events waiting for an app that has stopped reading. They go out as soon as it reads again.
- The clipboard and drag and drop between apps and onto the shell, with copy, move and ask actions, using the pointer or a finger. Selecting text does not publish it to other apps.
- Frame timing through `wp_presentation`, `wp_fifo_v1` and `wp_commit_timing_v1`.
- Display arrangement through `wlr-output-management`, and each display's place through `xdg-output`.
- Idle notifications through `ext_idle_notify_v1`, timed from the last input. An idle inhibitor on a shown surface holds them off, and so does an app keeping the session awake through the session manager. Sandboxed apps wait at least ten seconds.
- On the main display, Kestrel gives each full-screen app or game a temporary workspace beside its desktop. The desktop keeps its number and its place, even when empty. Kestrel moves the window and its dialogs together and animates the window bounds while the desktop slides. Windows on other displays stay in place.
- Maximizing reveals the larger layout at its native scale. Until the app has drawn it, its last picture grows with the window, with the outermost pixels filling the new space and the same blur behind, and then fades into the new one. A full-screen video grows out of its player and shrinks back into it. Kestrel finds the player from what a focused app redraws: a rectangle that changes six frames in a row, on the window's own surface or on a subsurface. Controls and subtitles drawn inside it don't count against it, and a video that played for three seconds is still known while it's paused, until the page around it is redrawn. Games, and windows without a likely player, move as a whole.
- Window styling: squircle corners, an outline and a soft shadow. Windows grow in when they open, fade out when they close, fly to their taskbar button when minimized, and lift slightly with a deeper shadow while being dragged (shadow only with reduced motion). Fullscreen windows have square corners. Maximized windows, snapped windows and tiles without gaps round only the corners facing a taskbar that floats or has the Gradient or Transparent look. With high contrast those looks are drawn solid, so only a floating taskbar counts.
- Dialogs stay above the window they belong to, named through `xdg_toplevel` or `WM_TRANSIENT_FOR`. While a modal one is open, marked through `xdg-dialog-v1` or `_NET_WM_STATE_MODAL`, clicking in that window focuses the dialog instead, though a title bar drawn by Roof still moves the two together. The window is dimmed too, which `/org/gnome/mutter/attach-modal-dialogs` turns off. Dialogs minimize, come back and change workspace with their window, and minimizing a modal one minimizes its window as well.
- Snapping: dragging a window to the left or right edge fills that half of the screen, to a corner a quarter, and to the top the whole screen, with a glass preview, while windows float. A window whose smallest size is larger than its spot lines up with the edge of the screen the spot touches.
- Resizing: an app gets one new size per frame at most, and the next one once it has drawn the last or 100ms have passed. The edges that aren't being dragged stay where they are until it has drawn the final size.
- New windows that cover more than 80% of the screen open maximized and restore to at most 80% of its width and height. Others that are still larger than the free space next to the taskbar open at the size that fits. `/org/gnome/mutter/auto-maximize` turns this off. Dialogs open on the display their window is on.
- When a window closes, the focus goes to the window it belongs to, or else to the one used most recently. Windows kept on top get no preference.
- Title bars drawn by the shell for windows that ask through `xdg-decoration`. Such windows, and windows that draw nothing outside their window geometry, can be resized from 8px past their edges.
- `kestrel_window_v1` keeps a window out of the window list, so out of the taskbar and the window switcher, and keeps it above other windows, as palettes, launchers and tray popups need. Destroying the window state object undoes both. From version 2 it tells apps that Kestrel resizes their windows from just outside their edges.
- [Alerts](/build/alerts/) through `kestrel-alert-v1`, which Kestrel hands to the shell to draw. Alerts shown before their window appears, or after it closes, open on their own.
- The bell through `xdg_system_bell_v1` and from X11 apps through XKB, which the shell plays as `dialog-error` while event sounds and `audible-bell` are on. With `visual-bell` on, Kestrel also darkens the whole screen for a moment, or with `visual-bell-type` set to `frame-flash` just the window that rang. A bell within half a second of the last one doesn't flash again, and one within three seconds flashes once instead of twice.
- Kestrel pings a window through `xdg_wm_base` or `_NET_WM_PING` when it's focused, clicked, pointed at or asked to close. A window that hasn't answered within five seconds counts as not responding until it answers, and asking to wait checks again five seconds later.
- Windows come forward through `xdg-activation-v1` only with a token made for the latest key press, click or tap; otherwise they ask for attention. Kestrel keeps each app's last 64 tokens for a minute. The shell can always give the keyboard to one of its own layer surfaces this way, as the taskbar does for an alert without a window.
  - An app launched with a token that names it counts as starting until a window of it appears or 15 seconds pass.
  - Meanwhile the pointer shows it's busy.
  - X11 apps pass their token on in `_NET_STARTUP_ID`. The first window of an X11 app started another way comes forward as long as nothing was clicked or typed since the app connected.
- Text input through `zwp_text_input_v3`, input methods through `zwp_input_method_v2`, and on-screen keyboards through `zwp_virtual_keyboard_v1`.
  - Kestrel composes dead keys, Compose sequences and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>U</kbd> codes for the text fields apps announce, from `~/.XCompose` or the language's own table, so they type the same in every toolkit. Every other key goes straight to the app.
  - The keys go to IBus instead while one of its input methods is the current input source.
  - Each seat has one primary input method. IBus uses the desktop seat. Roof’s on-screen keyboard, dictation and character picker can insert text there without taking the keyboard grab from IBus. In an app without text input, Kestrel types what dictation, the picker and extensions insert, with a keymap made for its characters. The automation seat has its own focus and input method.
  - With version 2 of `zwp_text_input_v3`, the app with keyboard focus can ask Roof to show or hide the keyboard for its active text field. Roof shows it after touch input on a computer without a keyboard, or when the on-screen keyboard is enabled in Accessibility. While locked, only the lock screen can ask.
  - Candidate lists sit under the text cursor.
  - Kestrel answers every update of a text field with `done`, along with the text being composed. Chromium 156 to 159 hold the next cursor position back until they get it, and the emoji picker and clipboard history open beside that position.
  - A floating window whose field the keyboard would cover slides up above it.
- Apps such as virtual machines can take every shortcut through `zwp_keyboard_shortcuts_inhibit_manager_v1` once the person allows it. Super+Escape gives the shortcuts back.
- X11 apps through Xwayland:
  - Xwayland starts when the first one connects and stops ten seconds after the last one leaves. If it stops by itself, Kestrel is soon ready to start it again. When it keeps failing, Kestrel waits a little longer each time, up to half a minute, and closes the connections of waiting apps so they can say what's wrong.
  - X11 windows share focus, stacking and the clipboard with Wayland windows. Clipboard contents of any size are passed on in pieces as they arrive. If either side disappears or stops for 15 seconds, Kestrel ends the transfer.
  - Files, text and anything else can be dragged between X11 and Wayland apps, copying or moving. Kestrel speaks XDND with the X11 side and `wl_data_device` with the Wayland side.
  - While no X11 window has the focus, X11 programs outside a sandbox and sandboxed ones with `background-clipboard` can still copy, such as `xclip` in a terminal. When any other program tries, Kestrel takes the clipboard back, so what a Wayland app copied stays. `xclip` and others leave a child process behind to hand out what they copied. Kestrel then checks the process that holds the connection now, and a program it can't find or read counts as sandboxed.
  - X11 apps can open maximized, fullscreen or on top through `_NET_WM_STATE`, and ask for attention. A window that moves itself stays on the screen, and one that's maximized, snapped, tiled or being dragged keeps its place.
  - The focused X11 window gets the keyboard back when a launcher closes or another app takes it.
  - They draw at the highest display scale, with the fonts and cursor from Settings passed on through XSETTINGS and the `Xft` and `Xcursor` resources, which follow Settings as it changes. Windows that set no cursor of their own show the theme's arrow. When an X11 app shows a cursor from the theme, Kestrel recognises the picture and draws that shape itself, at the display's own size and scale. A cursor an app draws itself keeps its size.
  - Kestrel merges `~/.Xresources` with the desktop font and cursor settings. It publishes the accessibility bus address on the root window and keeps GTK input methods, modules, contrast and font changes in sync through XSETTINGS.
  - X11 apps compose dead keys themselves. With an input method among the input sources, they use IBus through XIM: Kestrel runs the XIM server next to Xwayland, and apps start with `XMODIFIERS=@im=ibus`.
  - Apps that never learned to scale are enlarged instead: those in `/com/lantharos/luft/x11-upscaled-apps`, which the window menu's Enlarge changes.
- Glass uses the desktop material (`com.lantharos.luft.glass material`, Luca by default). A client marks what to blur with `ext_background_effect_v1` and can request a specific material, corners and [lenses](/build/glass/#lenses) with `kestrel_glass_v1`.
  - When `blurs` in `com.lantharos.luft.glass` asks for the wallpaper only, or the power saver is on and `wallpaper-on-power-saver` is set, Luca and Maris draw from a frosted copy of the wallpaper. Kestrel renders it once per display at half size, blurred, and again only when the wallpaper or the display's size changes, so this glass is a single textured quad with no screen copy, no blur and no extra damage. During workspace slides, the taskbar samples the cached wallpaper at the same horizontal offset as the desktop. Pulled past the first or last workspace, the wallpaper stretches from that edge of the screen instead of leaving it, and the taskbar samples it stretched the same way. Rina reads a clear half-size copy for what it bends and one blurred as far as its frost, of which there are up to two, for the desktop's glass and for windows. Kestrel keeps each copy only while some glass uses it, and follows the power profile through `net.hadess.PowerProfiles`.
  - Maris is Roof's surface colour, raised to the lightness of #2C2C2C in dark style, blended with the blurred wallpaper. On vivid wallpapers it leans further toward the surface colour, by how much the wallpaper's colourfulness passes a soft knee, so the surface stays calm.
  - Rina follows the Liquid Glass preset in Blur My Shell. The pane and its lenses use their own outlines to bend the background and catch light along the top and bottom. The bend falls away from the rim, with a nominal edge size of 32 logical pixels limited by the shape. Kestrel draws a pane in strips, each with only the lenses in its rows, so a pixel never looks through lenses elsewhere on the pane. It samples seven points only where the colour separation exceeds a fifth of a pixel. The bright line along the rim narrows towards the corners and spans at most 2.25 pixels.
  - When a [panel stretches from its anchor](/build/glass/#stretching-panels), Kestrel blends the panel and drop into one outline. Luca and Maris apply their blur, tint and grain across the join. Rina bends the background and catches light around the outside of the combined shape.
  - Live glass keeps its blur until something within the blur's reach changes, so typing in a see-through window redraws the text and nothing around it.
  - Rina's frost, `rina-frost` for the desktop's own glass and `rina-window-frost` for windows, sets how wide its blur is, from sharp to as wide as Luca's. A narrower blur goes through fewer halved pictures, so it also costs less.
  - Only the first sixteenth of the frost mixes the blur with the sharp background. Above it, Kestrel samples the blur alone and skips the copy of the sharp background.

## Sandboxed apps

Sandbox engines such as Flatpak give their apps sockets of their own through `wp_security_context_v1`, and every connection made through one carries the engine, app ID and instance ID the engine gave it. Kestrel judges any other client by the process that connected, through a pidfd and `luft-identity`, the way [Who an app is](/inside/security/identity/) describes: a `.flatpak-info` at its root makes it the app named there, and a process that can't be read counts as sandboxed. Apps with `full-access` in the permission store count as outside a sandbox. A client keeps how it was judged for as long as it stays connected, and its windows take their app id from its sandbox.

Sandboxed apps don't see the protocols in [What the shell gets](#what-the-shell-gets), `kestrel_window_v1`, input methods, virtual keyboards, display arrangement, or `wp_security_context_v1` itself, so an app can't open a socket that passes as another app. They can't capture the screen, and they get `ext-data-control-v1` only with `background-clipboard`. Apps with `window-capture` see the window list and record the windows they pick through `ext-image-copy-capture-v1`, and may show passive overlay surfaces that never take input, for notes over full-screen games. Taking the permission back stops their recordings.

## What the shell gets

These protocols are for the shell's own surfaces:

- Layer-shell for panels and the wallpaper. A surface made without an output goes to the one the pointer is on each time it is shown, and an on-screen keyboard to the one with the text field.
- Session locking through `ext-session-lock-v1`, which keeps the desktop out of sight and directs input to the lock screen.
  - The installed Roof shell can place the screenshot tool over the lock screen for the current lock. Only area and display captures are available there.
  - If the lock screen stops, its outputs stay a solid colour until a new one takes over.
  - `kestrel_lock_manager_v1` shows the session behind the lock surfaces, so they can fade away before unlocking. From version 2 it says `abandoned` when the session is locked with no lock screen, and says it straight away to a manager bound while that's so. From version 5 it says `locked` with whether the session is locked, when a manager binds and each time that changes. USB protection follows that, so it stays on when the guard or the lock screen starts again.
- The window list through `ext_foreign_toplevel_list_v1`. Each window carries its desktop entry as its app id: X11 windows are matched by `StartupWMClass`, class name or the sandbox of the process that opened their connection, and Steam games show as `steam_app_<id>`. When a launcher is added, changed or removed, the windows already open are matched again.
- `kestrel_toplevel_control_v1` activates, minimizes, maximizes and closes windows. It also:
  - keeps windows on top
  - reports the usable area on each display and the size and position during a move or resize, including character columns and rows for X11 apps with a size grid
  - lets Roof place a window in a [snap layout](/windows/snap-layouts/) or [tile](/windows/tiling/), return it to its floating position, or park it when it scrolls out of view
  - reports which windows want attention and which are X11 or enlarged
  - from version 6, reports which windows are fullscreen and the process each one belongs to
  - from version 7, reports which windows are games, the same ones variable refresh follows, and which have stopped responding, and waits for or force quits a window that has
  - from version 8, says where a window is on its display, title bar included
  - learns where each window's taskbar button is
  - passes on the icon each window sets through `xdg-toplevel-icon`
- `kestrel_decoration_v1` gives Roof a 30-pixel title bar above the window. Kestrel samples the top row of the app’s texture on the GPU, pixel for pixel with the part of the title bar's picture that shows. It extends smooth backgrounds and sidebar boundaries behind the controls. When the row contains repeated sharp changes, as in text or video, Kestrel blends towards a single colour from the more uniform areas to avoid vertical streaks, more so the busier the row is. That colour, how busy the row is and whether the title is dark or light live in a two-pixel texture for each bar. While the row keeps changing, as in a video, they ease towards each new frame over about half a second. The bar turns to a single colour quickly but goes back to an extended row over a few seconds, so it doesn't switch back and forth. A single change shows at once, and a second after the row stops changing nothing is redrawn. Roof uses the same Mochi window symbols that apps can request from the icon theme.
- `kestrel_alert_shell_v1` hands the shell every app's alerts to draw and answers them for the app, and says which window rang the bell. `kestrel_alert_sheet_manager_v1` places a shell surface over a window from the window list, below a given height from its top, as a sheet that moves, minimizes and closes with it and takes its keyboard focus. `set_top` moves that height when the next alert's titlebar ends elsewhere. For a window that draws its own titlebar, Kestrel reads the colour in the middle of the titlebar strip and sends it as `color` before the sheet's first size.
- `kestrel_window_preview_v1` draws live window pictures into shell surfaces. Kestrel draws the window there itself, so the picture never passes through the shell.
- `kestrel_workspace_manager_v1` lets Roof switch workspaces and turn the active workspace into a [board](/windows/board/). Kestrel keeps the window positions and zoom for each workspace. It draws the live surfaces at their positions on the board and converts pointer and touch coordinates back to app coordinates. Roof follows the board and the entered window to show the corner dock. Version 4 adds `track_board` for four-finger gestures. Roof finishes with `set_board` even when the gesture is cancelled. Version 5 lets Roof handle board text. Roof draws each note on a separate layer and keeps its text in memory. Kestrel places it in canvas coordinates, handles dragging and includes it when fitting the board to the display. A workspace with notes counts as occupied. Once zoom settles, Kestrel requests sharper buffers from visible Wayland surfaces, up to 4× scale. X11 windows keep their desktop coordinates while Kestrel transforms them and their menus together.
- `kestrel_swipe_manager_v1` lets the shell claim swipes by finger count and axis. A swipe in another direction goes to the app with the movement that decided the direction.
- `kestrel_shortcut_manager_v1` binds shortcuts, including held modifiers alone such as Super. Version 3 lets the handler consume held modifiers, so typing or clicking while dictating works normally.
  - Shortcuts can repeat and work on the lock screen.
  - Each press says which output the pointer is on.
- `kestrel_activation_v1` hands out tokens for processes the app in front started, and says which apps are starting. It also asks the shell to `reopen` apps whose windows a restart or crash took, with the keys of the windows to bring back.
- `kestrel_color_manager_v1` warms every display to a temperature, at once or over a given time. The newest manager wins, and the displays go back to neutral when it's gone.
- `kestrel_display_hold_v1` lets Roof try an arrangement of the displays. While Roof holds one, Kestrel applies arrangements without saving them. `keep` saves the current one, and letting go, also when Roof stops, brings back the one from before. Roof keeps its hold for 20 seconds while it asks, and the login screen only gets an arrangement that was kept.
- `kestrel_display_power_v1` turns the displays off and on, and says when they turn on again because of input.
- `kestrel_input_mode_v1` reports the pointing device, tablet mode, keyboard availability, direct input displays and automatic rotation. Version 7 also tells Roof which display received a hot corner activation, and version 8 inserts text for dictation and the character picker.
- `kestrel_shortcut_inhibit_prompter_v1` asks the person before an app takes every shortcut.
- `kestrel_window_recordings_v1` reports every window recording made by a program other than the capture helper, with the app it belongs to, says when each ends, and stops one when asked.

## Restoring windows at sign-in

Kestrel saves the main windows' app IDs, positions, sizes, workspaces, window states and keys to `$XDG_STATE_HOME/kestrel/session/windows.json`. It groups changes over half a second and writes them in the background. Window titles and process IDs stay out of this file; windows of one process share a number instead.

A window's key is the tag its app sets through `xdg_toplevel_tag_v1`. Kestrel never interprets it and ignores tags that are longer than 64 bytes or contain spaces or anything but printable ASCII.

When you confirm sign-out, Roof tells Kestrel whether you're installing an update. After an ordinary sign-out or restart, your choice to reopen apps controls what comes back. After an update or a power loss, Luft reopens the apps from the last saved session even if that setting is off.

At sign-in Roof opens each app once, or once for each process that had windows with keys, leaving apps that start automatically to the session manager. Adler passes the keys to the app in [`SABINE_RESTORE_WINDOWS`](/build/writing-apps/#bringing-windows-back). As windows appear, Kestrel matches them by app ID and key, restores their placement and brings the previous window to the front. A window whose key isn't in the record takes a place saved without a key first, then any place left for its app. Windows that reached past the edge of the screen are moved fully onto it.

## Crash recovery

`kestrel-wrapper` holds the Wayland socket and starts Kestrel again when it crashes or exits with an error, passing the socket in `WAYLAND_SOCKET_NAME` and `WAYLAND_SOCKET_FD` and setting `KESTREL_RESTARTED`. Kestrel notes the process of the command it ran in `$XDG_RUNTIME_DIR/kestrel/<socket>/session`, so a restarted Kestrel follows the shell that's still running instead of starting another, and ends the session when that shell does. When the first Kestrel failed before it ran its command, the next one runs it. After three crashes or errors within a minute the session ends.

Most errors never get that far. Kestrel logs one that belongs to a single event or app and carries on. When the GPU was reset or a frame couldn't be drawn, it starts over on a new GPU device and uploads every window again. Only four failed frames in a row, or losing the seat, make it exit.

Half a second after windows change, Kestrel writes where they are to `$XDG_RUNTIME_DIR/kestrel/<socket>/windows.json`: each window's process, app id, key, title, position, size, whether it's maximized, fullscreen, minimized, kept on top or snapped, and which one has the focus. After a restart it waits up to a minute for those processes to reconnect. A window from the same process and app, preferring the same key and then the same title, takes the saved place before its first configure, then its stacking, state and the focus come back. Kestrel follows the waited-for processes through pidfds, so an app counts as lost as soon as the last of its processes ends before its windows come back. Lost apps are handed to the first `kestrel_activation_v1` to reopen with their keys, or to the next one bound if that one is gone.

While the session is locked, a `locked` file sits beside the note. A Kestrel that starts again with it there comes up locked with no lock screen, so outputs stay a solid colour and nothing of the session shows. Every `kestrel_lock_manager_v1` hears `abandoned` whenever the lock screen is gone while the session stays locked, including one bound after a restart, and the guard starts the lock screen when it hears it.

Kestrel owns `com.lantharos.Kestrel` on the session bus and answers the [watchdog](/inside/system/recovery/)'s `com.lantharos.Kestrel.Health.Check` from a thread of its own: how long the oldest frame handed to a display has waited to be shown, and whether it is starting over after a GPU reset. The answer never waits on drawing or the display, so a stuck GPU shows up as a growing wait.

## Capture and remote control

- Screenshots and screencasts of a display or window go through `ext-image-copy-capture-v1`, into shared memory or straight into GPU buffers. Copies into shared memory are made on a thread of their own. They cover what changed on screen and what the client marked with `damage_buffer`, so a client that reuses a buffer has to mark what the buffer missed. The pointer is drawn in, or captured on its own as a cursor session. After five frames in a row that can't be drawn, a screenshot or recording ends with an error.
- `kestrel_area_capture_source_manager_v1` makes a capture source of a rectangle of one display, in its logical coordinates, for recording part of the screen. A frame comes only when something in the rectangle changed.
- `kestrel_screen_sharing_v1` tells the shell whether the screen is being shared, and capture clients hold a share for as long as a stream to another app runs. Recording the screen to a file doesn't count as sharing.
- Remote control goes through `kestrel_remote_input_v1`. A capture client limits a session to the keyboard, pointer or touchscreen and hands Kestrel a socket, which Kestrel answers as an EIS server.
  - Each shared display or window gets its own absolute pointer and touchscreen.
  - Everything held is released when the session ends.
  - A confined session reaches only the windows it shares, with their popups and dialogs. Kestrel drops input aimed anywhere else or sent while the person holds a key or button, skips its own shortcuts and says why it dropped something.
- Capture is offered only to the image's `/usr/libexec/kestrel-screencast` outside a sandbox, checked once per client through `luft-identity`. A development build also trusts the one in `KESTREL_BUILDDIR`.
- The clipboard goes through `ext-data-control-v1` to programs outside a sandbox, such as luft-portal for remote desktop sessions, and to sandboxed apps with `background-clipboard`, such as password managers that clear a copied password later.

`kestrel-screencast` takes these options:

| Option | What it does |
| --- | --- |
| `--output <connector>` | Captures that display |
| `--area <connector> <x> <y> <width> <height>` | Captures that rectangle of a display |
| `--region <x> <y> <width> <height>` | Captures that rectangle of the desktop, on the display holding its top left corner |
| `--window <identifier>` | Captures the window with that identifier from the window list |
| `--app-window <app id> <title>` | Captures the window of an app by its title |
| `--cursor` | Draws the pointer into the picture |
| `--cursor-metadata` | Sends the pointer beside the picture |

```sh
kestrel-screencast screenshot shot.png
kestrel-screencast --output DP-1 stream
kestrel-screencast --output DP-1 remote
kestrel-screencast --window 4f2a remote --confined
```

- **A screenshot without a target** puts every display at its place, at the largest scale among them, and prints each display's name, position and size.
- **`screenshot --settled`** of a window waits until it stops redrawing, for up to two seconds.
- **`screenshot --quick`** compresses lightly, for a picture that is read once and thrown away.
- **A screenshot into a folder** takes every target given at once and saves each as `<n>.png` in the order given, printing its number and size. With `--cursor-metadata`, the pointer goes into `<n>-pointer.png` where it’s over a target, and its position and size follow on the same line.
- **`stream`** prints the PipeWire node id, its serial, the size and the mapping id. It then sends a frame each time the picture changes, up to 60 a second, as DMA-BUFs when the consumer takes them and in shared memory otherwise.
- **`record`** streams the same way for a recording, which doesn't count as sharing the screen.
- **`remote`** prints `ready`, then takes a device mask byte and a socket for each EIS connection on its standard input. A byte without a socket waits until Kestrel has handled everything sent so far and prints `synced`. With `--confined` it prints `dropped held` or `dropped elsewhere` when Kestrel drops input.

luft-portal starts it for the ScreenCast, RemoteDesktop and Screenshot portals, the shell's screen recorder for recordings, and [tandem](#tandem) for pictures of windows and confined input into them.

## Portal dialogs

luft-portal answers the Account, AppChooser, Print, Usb and Wallpaper portals by asking through `com.lantharos.Roof.Dialogs`, which the guard serves only to programs outside a sandbox. Each dialog is its own prompt, and closing the portal request closes it.

A web launcher must point to an HTTP or HTTPS address without credentials. Its prompt shows the scheme, host and any explicit port, leaving the path and query private. The notification backend sends action signals directly to the desktop portal.

The Access portal goes through `com.lantharos.Roof.Access`: only the app in front may ask, one at a time, and its yes-or-no choices show as checkboxes whose answers go back with the result. The screen picker for ScreenCast and RemoteDesktop offers to remember the choice when the app asks to keep it until revoked, ticked for sharing the screen and unticked for control. Control also lists the keyboard, pointer and touchscreen the app wants, all unticked, and the clipboard when it asked for it. Remembered choices and what is shared now go through `com.lantharos.Roof.Sharing`, where Settings lists and revokes them and luft-portal closes a session whose choice was revoked. An app that asks to be remembered only while it runs gets no row to tick: luft-portal keeps that choice in memory, and it ends when the app quits. A remote desktop app can type any character of the layout in use, since Kestrel tells luft-portal the active layout and luft-portal holds Shift and AltGr as the character needs.

- **Account** shows your name and picture before the app gets them.
- **AppChooser** lists installed apps that open the file, with the last one chosen first. Apps that turn up while it's open join the list, and Schelf can find another.
- **Usb** lists the devices with their maker and serial, all chosen at first, and hands over only the ones left chosen.
- **Wallpaper** shows the picture before setting it, unless the app asks not to. The picture is copied to `~/.local/share/backgrounds` and used for light and dark style, where the wallpaper part picks it up.
- **Print** offers the printers from Settings, with copies, pages, paper, orientation, margins, two-sided and colour. On a printer that prints one side only, two-sided printing by hand prints the odd pages, asks you to turn them over, then prints the even ones.

## Global shortcuts

luft-portal answers the GlobalShortcuts portal by binding each shortcut through `kestrel_shortcut_manager_v1` and sending `Activated` when it's pressed and `Deactivated` when it's let go. `Activated` carries an `activation_token` from Kestrel, so the app can bring its window forward. An app's preferred shortcuts are only given when no shortcut of Luft's own uses them, no other running app holds them, and they leave typing and editing keys such as Ctrl+C alone; the rest stay unassigned. Before an app gets new shortcuts, `com.lantharos.Roof.Shortcuts`, which the guard serves only to programs outside a sandbox, asks the person, listing each one with its keys. `ConfigureShortcuts` opens a dialog through the same interface where the person picks a shortcut and presses new keys, and the dialog turns down keys that are taken or can't be used. luft-portal sends `ShortcutsChanged` once it's saved. Shortcuts are kept per app in `global-shortcuts` of `com.lantharos.luft`, so an app gets the same keys back, and a shortcut the person cleared stays cleared.

## Inhibit

luft-portal answers the Inhibit portal by passing each request on to `org.gnome.SessionManager`, so logging out, switching users and going idle wait while it's held, and the guard dims, blanks and locks only once Kestrel's idle timers run again. Holding off suspend also takes a logind `sleep` lock in `block` mode, which holds a suspend you start yourself. Closing the request ends both, and so does the caller leaving the bus. `CreateMonitor` sends `StateChanged` with `screensaver-active` from the guard's `org.gnome.ScreenSaver` and `session-state` from the session manager: running, about to end, or ending. The session waits to end until every monitor answers with `QueryEndResponse`.

## Starting and running in the background

luft-portal answers the Background portal, which an app in a sandbox needs to start when you sign in. It answers `GetAppState` from Kestrel's `com.lantharos.Kestrel.OpenWindows`, asked only when the portal wants to know. An app without a window is left alone: `NotifyBackground` lets it go on without showing anything, and an app you refused the background counts as running, since the portal would end it otherwise. That refusal only keeps it from starting at sign-in.

The portal itself writes the entry in `~/.config/autostart`, always as a Flatpak. For an app from Schelf, luft-portal puts the command right as soon as the entry appears: its launcher's own, which goes through Schelf's sandbox, with the arguments the app asked for.

## Portal settings

luft-portal's Settings portal also answers `accent-color` in `org.freedesktop.appearance` from `com.lantharos.Roof.Appearance`, `tablet-mode` and `keyboard-attached` in `com.lantharos.luft` from `kestrel_input_mode_v1`, and `serial` in `org.gnome.fontconfig`, which counts changes to `FontconfigTimestamp` on `org.gtk.Settings`. Each sends `SettingChanged` when it changes.

## Roof

Roof is a few Adler programs, so a crash in the desktop never takes down the lock screen or a question being asked. `roof` is the only command; the parts live in `/usr/libexec/roof`, and the crates are grouped by what they're for:

| Part | Does |
| --- | --- |
| `roof` | Starts every part except the recorder, and IBus while the input sources hold an input method, and starts a part again whenever it stops: at once the first time, then after a wait that grows to at most 30 seconds while it keeps failing. `roof --greeter` runs the login screen instead |
| `desktop/wallpaper` | Still, live, shuffled and conditional wallpapers, and the [accent and palette](#colours) taken from it |
| `desktop/shell` | Pinned, starting and open apps, Start, the keyboard layout, tray apps, quick settings, notifications, the calendar and window title bars. Also the pop-up for media, brightness and other keys, the keyboard layout and window switchers, the fade to black before the session locks or ends, the dialog confirming signing out, restarting or powering off, app alerts, and the dialog for a window that stopped responding, which waits a minute for fullscreen windows and games. Plays the bell and notification sounds, keeping notifications quiet while the screen is shared or a fullscreen game has the focus, and leaving out the default sound when the app plays its own within half a second. A power button press that wakes the displays does nothing else, and brightness is kept for each display. Reopens apps a crash took. The [screenshot tool](/desktop/screenshots/) on <kbd>Print</kbd>, with the recording indicator on the taskbar |
| `desktop/keyboard` | The on-screen keyboard |
| `security/monument` | The lock screen on every display, and with `--greeter` the login screen |
| `security/guard` | Dims at half the idle time, turns the displays off at the idle time and locks after the grace period, turns them off again 30 seconds after the screen locks or the computer wakes to a locked screen, turns them off before the computer sleeps and holds sleep back until they're off and the lock screen is drawn, so waking lights them once with the lock screen fading in, locks again when the lock screen is gone from a locked session or when something asks for it while the last one is still fading away, answers `org.gnome.ScreenSaver`, serves `com.lantharos.Roof.*` for activation and luft-portal's pickers and dialogs, asks whether apps may record windows, use a drive, know the location or take connections from other devices, is Geoclue's agent and polkit's agent for the session, and asks for what Luft Keyring and luft-pinentry need through the [prompt interfaces](/inside/desktop/prompts/). It tells USB protection whenever the screen locks or unlocks, and says once when new devices have to wait because it wasn't believed |
| `security/prompt` | Dialogs that ask the person, the administrator prompt, the screen picker, the colour picker and whether to send a crash report |
| `security/auth` | Signing in, shared by the lock screen, the login screen and the administrator prompt |
| `system/extensions` | Runs [extensions](/build/extensions/how-extensions-run/), sends their controls to the shell and connects to Kestrel for sprites, shaders and input sounds |
| `system/notices` | Notices about updates, Luft moving, graphics resets and memory, asks about crash reports, confirms a new start of Luft, and serves `com.lantharos.Roof.Memory` with the open windows for the memory watcher |
| `system/screencast` | Records the screen for the screenshot tool, as [below](#recording) |
| `system/tandem` | Lets developer tools see and use windows, as [below](#tandem) |
| `system/daylight` | Night light on its schedule, from sunset to sunrise where the computer is or between chosen times, easing between temperatures, and the dark style schedule. Serves `com.lantharos.Settings.NightLight` |
| `system/tones` | The accent and palettes taken from a wallpaper, shared by the wallpaper part and the login screen |
| `system/settings`, `system/status` | The settings and system state every part follows, without Adler, so the guard, notices and night light stay small |
| `system/feeds` | What the Adler parts show from those settings and that state |

Every part with an interface takes light or dark, contrast, text size and square corners from the `desktop` feed, and Adler applies them to everything the part draws. What should stay round with square corners, such as the hands of a clock, sets `round`.

Roof’s `daylight` process owns the Night Light interface in a desktop session. It sets a timer for the next change in warmth or dark style and follows clock changes, time zones and wake from sleep. During a gradual change it updates the target temperature once a minute and Kestrel eases between targets.

The shell, the keyboard, the lock screen, the prompts and the extension service are one program, `parts`, installed under all five names. It runs the part it is named after, going by `/proc/self/exe` and never by the name it was started with, so the script engine is on the disk once and its code is in memory once, however many parts are open. Each part is still a process of its own.

The shell follows the D-Bus on one thread, over one connection to each bus that all of it shares. Work on that thread never blocks: files and slow programs go to other threads, and a call that waits for a person or a device, such as sleeping behind a password or connecting headphones, gets a connection of its own. The names that sandboxed apps may talk to, for notifications and the tray, have their own connections too, because a sandbox that may reach one name of a connection reaches all of them.

A crash report names a part as `roof-` and its name, such as `roof-shell`.

The emoji picker uses the first directory in `XDG_DATA_DIRS` that contains `luft/characters.json`. It reads translated names from `luft/emoji-annotations` in the same directory. A nested session can use a separate catalog by putting its data directory first in the search path.

### App icons

Adler watches desktop entries and icon directories, including Flatpak exports. It groups changes from an installation or update so Start, search and the taskbar can refresh together. If an icon arrives after its desktop entry or changes at the same path, it updates while the app is open.

A name or icon the person gave an app in Schelf replaces the app's own, and the app can still be searched for by the name it came with. With the Tinted, Clear or Monochrome style, the wallpaper part draws every icon once into a new folder in `~/.cache/kestrel/app-icons` and then points `current` at it, so all icons change together and showing one costs the same as an original icon. Clear icons have the glints on their edges and the shadow under the glyph drawn in. Where the glass is Rina, Adler also asks for a lens under each plate, so it bends what is behind it.

The tray uses the icon an app supplies by name or as image data. If neither is available, Roof checks the app’s sandbox identity through its D-Bus connection and uses the installed app icon. That lets a Flatpak keep its temporary files private.

### Opening panels

Desktop context menus open below and to the right of the pointer. Kestrel flips each direction independently if the menu would cross a screen edge. Roof uses a one-pixel overlay at the click to keep the menu above windows. Checkmarks appear on the right, so toggling desktop icons leaves the labels aligned.

Submenus open beside the selected row. Right Arrow opens a submenu, and Left Arrow or Escape closes one level.

Taskbar panels open from the edge of the bar, level with the click. The wider the panel, the more of the edge it spreads across. The glass rises up to four pixels at the point of contact, within the popup surface, so the taskbar buttons stay still. Adler uses the position Kestrel gives the popup to keep the drop aligned when the panel has to slide sideways. With reduced motion the panel opens at its final size.

Quick settings and the calendar share a popup when both buttons use the same anchor. Roof asks Kestrel to send presses on the parent layer through `kestrel_window_manager_v1.handle_parent_press` (version 3). Adler passes the pressed button’s name to Roof. Switching replaces the contents and redirects the resize spring from its current size and velocity. Presses outside the parent layer still dismiss the popup, and so do bringing another window forward and switching workspaces. A popup that is closing gives the keyboard and pointer back at once with `yield_grab` (version 4), so what is typed during its animation reaches the window underneath.

When a popup or overlay closes, Adler destroys its Wayland surface and stops drawing. It keeps up to 32 MiB of Vulkan buffers for reuse. A matching panel can take those buffers once the compositor releases them. Adler paints the new contents before showing the panel. Up to 8 MiB of textures can also stay on the GPU while the app still holds the images.

Roof makes a small copy of the wallpaper, takes the desktop colours from it and keeps it in `~/.cache/roof/wallpaper` until the wallpaper changes. Task View uses that copy for the workspace strip, so opening the overview never has to decode the full wallpaper.

### Finding apps and windows

Start searches apps, open windows, settings and actions. It can also show a calculation or conversion as you type. Choosing a web search sends the query to the selected search engine.

Kestrel checks the two exposed upper corners of each display. Entering the outermost two logical pixels starts a one-shot timer. If the pointer stays there for 180 ms, Roof opens Task View on that display. The pointer must move at least 16 logical pixels away before the corner can fire again. The **Hot corners** switch in Settings controls `org.gnome.desktop.interface enable-hot-corners`.

Swipe sideways with three fingers to change workspaces. In scrolling mode three fingers move through columns, and four fingers switch workspaces. With Board enabled, swipe up with four fingers to enter the board and down to leave. Swipe down from the desktop to open Task View. Middle-click a window there to close it. With reduced motion, the previews fade into place.

The taskbar shows active print jobs. Open the printer icon to see the queue and control a job. `luft-settings` renews its print event subscription shortly before it expires and when the computer wakes. It keeps temporary queues alive only for printers on home networks, local printers and printers you chose.

### Notifications and devices

Roof handles freedesktop and GTK notifications. The Notification portal forwards messages to the GTK service, which uses the app and notification IDs to replace or withdraw an earlier message. Retained GTK notifications return to the centre after a restart without replaying their banners or sounds. The DynamicLauncher portal sends launcher approval requests to the guard.

The guard tracks GTK mount prompts by the caller’s D-Bus connection. When that connection closes, the guard dismisses its prompts. Roof checks the session and automount inhibitors before mounting a removable drive. A captive network offers a sign-in action for that connection.

### Displays and quick settings

Hold <kbd>Super</kbd> and press <kbd>P</kbd> to cycle through display layouts. Release <kbd>Super</kbd> to apply the selection or press <kbd>Esc</kbd> to cancel. Join displays places them side by side. Mirror uses the largest resolution they share. A computer with both built-in and external displays can also use either group on its own.

Settings and the taskbar share Roof’s view of the displays. Kestrel matches touchscreens and pen displays to their connectors. A direct input display can use the touch taskbar independently, while mirrored displays keep the regular one. Settings sends a layout with the primary display first. Kestrel checks the serial, saves the choice for that set of displays and tells Roof when it changes.

Settings uses the same backlight and DDC/CI controls as the brightness keys and Quick settings. Roof owns the hardware connections and sends changes to Settings.

Quick settings shows brightness for displays with a controllable backlight or DDC/CI. The slider adjusts them together. Open its arrow for a slider per display. Airplane mode appears when there are radios to switch off, and Auto-rotate appears on devices with an accelerometer. Right-click quick settings to add the Screenshot tile. When you drag a tile, Adler draws it over the other controls, all the way to the rounded edge of the panel.

When a Wi-Fi network needs a password, NetworkManager asks Roof’s guard. The guard checks the caller and opens a separate prompt. The guard looks up saved credentials by the NetworkManager schema, connection UUID and setting. The password travels over a private pipe to the guard and goes straight back to NetworkManager.

### Recording

D-Bus starts the screencast part when a recording is wanted, as `luft-screencast.service`, and it quits 30 seconds after the last one. It serves `com.lantharos.Roof.Screencast` at `/com/lantharos/Roof/Screencast`, with `ScreencastArea`, `StopScreencast` and the `Error` signal. Only the shell may call it. The `output` option names the display an area's coordinates are on; without it, the area is in desktop coordinates.

It streams the picture from `kestrel-screencast` into GStreamer, and encodes H.264 on the graphics card, through VA or NVENC, or with x264 when there's no encoder for it. VP8 comes last. An encoder that crashed is remembered and passed over. Recordings go into `~/Videos/Screencasts`. A file name template expands `%d` and `%t` to the date and time. Recording stops when the caller leaves the bus.

### Tandem

Roof serves `com.lantharos.Roof.Tandem` at `/com/lantharos/Roof/Tandem` for the [Tandem command](/inside/desktop/kestrel/#tandem). The desktop service checks the caller’s process and systemd unit. Guard prompts separately for private workspaces, desktop viewing and desktop control. The taskbar and Settings list active permissions through `com.lantharos.Roof.Sharing`. Kestrel draws a glow around a display while the workspace it shows has a window an agent uses. Roof reports which window an agent looks at, and Kestrel knows which ones it controls or was handed. Kestrel draws the blue Tandem pointer separately from your own, so each keeps its position when the other moves.

Kestrel advertises `seat0` and `seat-agent` at startup. It checks the Wayland connection that owns the target window for a pointer and keyboard on `seat-agent`. The agent has its own pointer focus, keyboard focus and modifier state. Adler tracks hover, press, drag and keyboard events separately for each seat. How an app handles simultaneous input depends on its toolkit. Tabs, document state and text insertion points can still be shared.

Adler registers each toplevel with `adler_semantics_v1`. Roof checks observation permission and the screenshot policy before requesting a snapshot. Kestrel forwards the reply socket to the provider for that surface. Apps without a provider still support visual inspection.

Agent drag offers stay within the target. The agent has a clipboard for its current connection. When an app uses one clipboard for both seats, Kestrel switches offers as input changes hands. Before a switch it can retain up to 16 formats totalling 16 MiB from that client. App-internal clipboard caches, larger selections and delayed transfers can behave differently. Agent keys bypass the desktop input method.

For single-seat clients Kestrel routes agent input to that client’s `seat0` devices. Other connections retain their focus. Windows on one connection share input, so a strip above the target shows how to interrupt the agent. **F8** ends its active input connections for that window and blocks further input until resumed. Until then, your own clicks and keys in that client go nowhere, so an accidental click doesn’t interrupt the agent.

Pointer input is hit-tested against the target window’s surfaces. Kestrel draws the pointer and strip in the window’s stacking order and continues sending frame callbacks while the target is covered or minimized, or the display is off. A private workspace runs its own Kestrel instance. It tells the desktop through `kestrel_window_state_v1` when an agent shares a program’s controls, and the strip goes above the workspace’s window instead of over the program inside. Address the app inside it directly. Its outer window rejects Tandem input.

On a native agent workspace, Roof registers the program’s systemd scope with Kestrel before releasing the launch process. Kestrel places matching windows there without switching the visible workspace. Handing off a desktop window reserves its original workspace for its return. Capture and input use the window’s own surface tree, including its popups, while it is away.

Each private launch starts a nested Kestrel and a private bus. Kestrel places its window on a new workspace without switching to it. The nested service checks its owner and asks the desktop service to validate access on each operation. Locking the session or opening a system prompt blocks access. The organization’s screenshot policy applies to pictures and inspection. Stopping a launch ends its scope.

Pictures come from `kestrel-screencast`. Roof keeps a [confined](#capture-and-remote-control) input connection open between commands to the same window. Changing targets releases that connection. Revocation interrupts active input, including a held key in a private workspace.

### Login screen

Run from greetd as `kestrel roof --greeter`, Roof starts the login screen. Both the lock screen and the login screen show the on-screen keyboard for touch input without a keyboard attached, or when enabled in Accessibility. They draw the keys themselves using the current keyboard layout. Both take typing as soon as they appear, over a plain background until the wallpaper is frosted. Frosted wallpapers are kept in `~/.cache/roof-monument`, so each one is only made once. Keystrokes go directly to the sign-in field, which never shares its contents with an input method. The login screen is the lock screen's look and sign-in for whoever picks their account from the list at the bottom right, or types its name under Another account when accounts are hidden. It shows each account's wallpaper, style and clock from `com.lantharos.Greeter1`, the [login screen settings](/inside/desktop/kestrel/#the-session), cross-fading the frosted wallpaper as people are picked. The accent and palette come from the wallpaper shown, sampled the way the wallpaper part does it, and colour the picked account and the focused field. It offers the installed Wayland sessions, larger text, the screen reader and the other accessibility switches, the computer's own keyboard layouts from `org.freedesktop.locale1`, and only the power actions logind allows. It turns Num Lock on or off as the login screen settings say, through `numlock-state` in `org.gnome.desktop.peripherals.keyboard`, which Kestrel follows, and keeps the power button to ask what it should do. After two minutes without input it goes back to the clock.

Signing in is one conversation with greetd, which allows only one at a time. It opens on the way the person signed in last, or the best one `com.lantharos.SignIn1` lists, and the menu beside it switches to the others: the fingerprint reader, a security key or a smart card. While the reader listens or a key or card is waited for, typing switches to the password and keeps what was typed, and when the reader gives up the password takes over. Results from fprintd only change what the prompt shows.

Once someone signs in, the login screen remembers their session and way of signing in, asks greetd to start the session with their language, fades everything but the wallpaper, and ends. A fingerprint shows its tick for a moment before the fade. Kestrel ends when the command it started does, and greetd starts the session.

The session’s Kestrel leaves the login screen’s last picture on the displays while the desktop loads behind it. Roof covers the desktop with the same frosted wallpaper, waits until the taskbar is laid out, and asks for the session to be shown with `kestrel_lock_manager_v1.reveal`. Only then does the cover slide or fade away, the way the lock screen does. With clear glass there is no cover. If Roof never asks, the session is shown after five seconds.

### Wallpapers

Roof reads PNG, JPEG, WebP and SVG pictures itself and hands every other format, such as AVIF, JPEG XL and HEIC, to a glycin loader in its own sandbox. When a picture can't be read, the one already showing stays, or Luft's own wallpaper appears at sign-in. The first picture of a session is kept in `~/.cache/roof/wallpaper`, scaled to the displays, so signing in shows it without decoding anything. The login screen gets a JPEG copy of a picture in a format it can't read.

### Live wallpapers

Kestrel sends frame callbacks to a live wallpaper only while some part of a display's work area is visible behind the windows. It asks for one with each new frame of the video, so a video at 30 frames a second draws 30 times a second on any display. Once all displays are covered, playback stops advancing. After ten seconds without a frame callback, `roof-live` releases the decoder and waits for a callback to resume.

The video reaches Kestrel in NV12, as decoders put it out, and Kestrel turns it into RGB as it draws it. CUDA and VA scale frames larger than the display down first. Without them, `roof-live` sends the frames in their own size.

### Colours

The wallpaper part samples the wallpaper on a 48×48 grid and builds the accent and [palette](/build/colours-and-motion/) from `accent`, `accent-color`, `pure-black`, `app-icon-style` and `app-icon-tint` in `com.lantharos.luft`. It serves them as `com.lantharos.Roof.Appearance` at `/com/lantharos/Roof/Appearance`, with the same properties as `com.lantharos.Kestrel.Appearance` plus `WallpaperChroma`, the mean colourfulness of the wallpaper that Kestrel softens Maris by, and writes the nearest named accent to `accent-color` in `org.gnome.desktop.interface`. It keeps a glyph per installed app in `~/.cache/kestrel/app-glyphs`, drawn again when apps come or go, get a custom icon or the icon theme changes.

Settings handles [theme files](/inside/desktop/themes/). Opening a file asks before adding it to the library. Select the new theme under Appearance → Themes to apply it.

The other parts follow the accent through `status`: checked quick settings tiles, sliders and level bars, the suggested button of a dialog, ticked checkboxes, the focused sign-in field, today and the chosen day in the calendar, progress on taskbar buttons, and the solid and accent taskbar looks.

Every part also follows **High contrast** and the text size from Settings. In high contrast panels and the taskbar are opaque, quiet text gets the full text colour and borders are much stronger. Text grows on its own, so panels keep their width.

### The administrator prompt

When a change needs an administrator, polkit asks the guard, which only takes requests from the owner of polkit's name and registers again each time polkit starts. It waits until the screen is unlocked, then starts `prompt polkit` with the request on its standard input. The prompt runs polkit's helper itself, so what is typed never leaves it.

The prompt names the app that asked: the nearest process that started the request and belongs to an installed app, or the process itself. It offers the administrators polkit named, with the system administrator only when nobody else may, and opens on the best way each one signs in, as `com.lantharos.SignIn1` lists them. The fingerprint reader listens alongside the password, and an account without a password only confirms.
