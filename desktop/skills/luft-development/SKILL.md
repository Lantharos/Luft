---
name: luft-development
description: Build and exercise Luft OS components, desktop extensions and images in a Luft source checkout.
---

Check the component README and desktop/versions.env before testing changes across the desktop stack. The running image can be older than the checkout. Build the matching components together when their protocols change.

Use `luft extension --help` for local extension development. Test UI changes in a private Tandem workspace, then inspect the rendered result. Run boot, disk and installation checks in os/vm. Keep test mounts and loop devices off the host.

For image changes check the component's image.toml and the staged installation paths. Luft's system image is read-only.
