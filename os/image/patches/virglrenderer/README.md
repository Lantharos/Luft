# virglrenderer patches

The image build rebuilds Fedora's virglrenderer package with these patches ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the newest version in Fedora's repositories. QEMU uses it to give virtual machines the graphics card through virtio-gpu, Vulkan included through Venus.

| Patch | Why |
| --- | --- |
| `plain-sync-fences.patch` | Venus tells a virtual machine its GPU work is done by waiting on a fence for each submission. Those fences were made exportable as sync files, though nothing exports them, and on NVIDIA's driver every wait on such a fence takes at least 10 ms, however soon the work finishes. Vulkan apps in a virtual machine stalled 10 ms on every wait, so games stopped near 100 frames a second, and a 1080p frame that takes 0.4 ms on the computer itself took 10.3 ms in the virtual machine. With plain fences it takes 0.5 ms |
| `tiled-gbm.patch` | Virgl and Venus agree on a buffer layout so Vulkan can import OpenGL frames directly. This lets Sabine share Chromium frames with Kestrel on NVIDIA hosts. |

Both patches target virglrenderer 1.3.0, the version Fedora 45 ships.

## Upstream

`plain-sync-fences.patch` is [virgl/virglrenderer!1742](https://gitlab.freedesktop.org/virgl/virglrenderer/-/merge_requests/1742), which isn't merged yet. [UPSTREAM.md](UPSTREAM.md) has its description.

`tiled-gbm.patch` backports [GBM buffer tracking](https://gitlab.freedesktop.org/virgl/virglrenderer/-/merge_requests/1644), [tiled allocations](https://gitlab.freedesktop.org/virgl/virglrenderer/-/merge_requests/1654) and [Mesa GBM usage flags](https://gitlab.freedesktop.org/virgl/virglrenderer/-/merge_requests/1687). Luft also enables the layout negotiation on NVIDIA.
