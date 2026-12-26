---
title: Testing
description: How to check a change, try it in a nested or hidden desktop, and measure its frames.
---

Each repository is checked with the tools of its language. Apps, services and everything that needs a real computer are covered in [Testing apps, services and VMs](/inside/testing-vms/).

## Checks

| Where | Run |
| --- | --- |
| Kestrel, Adler, Roof and Luft | `cargo fmt`, `cargo clippy --all-targets -- -D warnings` and `cargo test` |
| Roof | `bun run check`, for its TypeScript and translations |
| A Luft app or web package | `bun run check` in its folder |

## Trying the desktop

Inside another Wayland desktop, Kestrel runs as a window. Check out Kestrel, Adler, Roof and Luft side by side, build them, and start Roof in it from the Kestrel checkout:

```sh
cargo run -- sh -c roof
```

With `--headless --virtual-monitor 1280x800` it runs on a display nobody sees. [Running it](/inside/desktop/vulkan-compositor/#running-it) lists the other options and where Kestrel finds Roof.

A nested desktop still reads and writes your settings and talks to your services. To keep a test away from them, give it its own `HOME` and `XDG_CONFIG_HOME` and start it under `dbus-run-session`.

## Measuring frames

`KESTREL_PROFILE` writes a report of frame timings, which `tools/budget.py` in Kestrel checks against each display's refresh rate. [Measuring frames](/inside/desktop/vulkan-compositor/#measuring-frames) has the workload and the commands.

## A real computer

Startup, disks, installing and updating are tested in [virtual machines](/inside/testing-vms/#virtual-machines), never on the computer you work on.
