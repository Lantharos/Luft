# luft-portal

The session service behind the Settings portal for desktops other than today's Kestrel shell, which answers it itself. Apps read the colour scheme, contrast and reduced motion from it, plus the GNOME desktop settings and the app-visible keys of `com.lantharos.kestrel`, and it announces every change.

## Testing

Run it on a private bus next to `xdg-desktop-portal` with a `portals.conf` that prefers `luft`:

```bash
dbus-run-session -- sh -c 'target/debug/luft-portal & XDG_DESKTOP_PORTAL_DIR=<folder with luft.portal and portals.conf> /usr/libexec/xdg-desktop-portal -r & sleep 1; adwaita-1-demo'
```
