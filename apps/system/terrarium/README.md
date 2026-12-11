# Terrarium

Luft's virtual machines app. It shows the machines of the [machines service](../../../services/machines) live, through a native surface fed straight from QEMU's D-Bus display, and makes, snapshots, copies and deletes them. [Terrarium](https://docs.luft.computer/apps/terrarium/) covers using it and [Virtual machines](https://docs.luft.computer/inside/system/machines/) how it works.

`desktop` is the Rust side: the bridge commands in `bridge`, the screen in `display`, and the service's signals in `machines`. `src` is the Svelte interface.
