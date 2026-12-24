# IBus on Wayland

Kestrel advertises the desktop seat first and a separate seat for automation. IBus 1.5.35 stores one active input method. Its registry handler binds the second seat and its constructor binds that seat again, leaving the desktop without an input method.

`wayland.patch` keeps the first seat for the constructor. The panel selects the configured engine before the Wayland client reads its keymap, and only subscribes to X11 work area changes when it has an X11 root window.
