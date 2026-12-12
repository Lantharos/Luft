# QEMU patches

The image build rebuilds Fedora's qemu package with these patches ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the newest version in Fedora's repositories. Its packages are offered as a local repository while the image installs its packages, so they replace Fedora's as a set.

| Patch | Why |
| --- | --- |
| `reset-scanouts-in-main-loop.patch` | A machine with 3D graphics that rebooted or reset its graphics card while Terrarium showed it took QEMU down: the reset replaced the screen without a GL context, and the D-Bus display aborted on the texture it couldn't make |
| `screendump-gl-scanouts.patch` | Screenshots and thumbnails of a machine drawing with the graphics card failed, because QEMU's screen dump only reads the screen QEMU draws itself. With the patch, the D-Bus display reads the GPU's screen back in QEMU's own GL context. Opening a second display connection for it instead would take the screen away from Terrarium, since QEMU serves one peer at a time |

The patches are against QEMU 11.1.3, the version Fedora 45 ships, and apply to main as well.

## Upstream

Neither is submitted yet. [UPSTREAM.md](UPSTREAM.md) has their descriptions.
