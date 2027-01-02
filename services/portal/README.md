# luft-portal

The portal backend for Luft’s desktop. Kestrel’s portal configuration selects it for settings, shortcuts, inhibitors, sharing and app dialogs. Rover handles the file chooser and Luft Keyring handles secrets. A kiosk account gets only the Settings interface from this backend.

- Settings: apps read the colour scheme, contrast and reduced motion, plus the GNOME desktop settings and the app-visible keys of `com.lantharos.luft`, and it announces every change.
- ScreenCast and Screenshot: Roof's picker lets the person choose a display or window, and `kestrel-screencast` captures it, as a PipeWire stream or a PNG. Streams hand out GPU buffers where the app takes them and the pointer as metadata when asked, and an app that persists its choice gets the same display, or the window of the same app and title, again without the picker. A screenshot without the picker shows every display at its place, and PickColor opens Roof's colour picker.
- RemoteDesktop: after the person allows it in Roof, an app moves the pointer, clicks, scrolls, types and touches through Kestrel, with absolute positions in the coordinates of the streams it shares, or talks to Kestrel's EIS server directly through ConnectToEIS.
- Clipboard: a RemoteDesktop session that asks for the clipboard shares it both ways while it runs, through Kestrel's `ext-data-control-v1`.
- Background: an app that starts at sign-in or runs on without a window is left alone, and the startup entry the portal writes for an app from Schelf starts it through Schelf's sandbox.
- Access: Roof asks the person whenever the portal needs their permission.

## Testing

Run it on a private bus next to `xdg-desktop-portal` with a `portals.conf` that prefers `luft`:

```bash
dbus-run-session -- sh -c 'target/debug/luft-portal & XDG_DESKTOP_PORTAL_DIR=<folder with luft.portal and portals.conf> /usr/libexec/xdg-desktop-portal -r & sleep 1; adwaita-1-demo'
```

Capturing needs Kestrel and Roof running. Set `LUFT_PORTAL_SCREENCAST` to the `kestrel-screencast` built next to a development Kestrel, which trusts it through `KESTREL_BUILDDIR`.
