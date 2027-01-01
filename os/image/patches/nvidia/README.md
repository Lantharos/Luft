# NVIDIA patches

The image builds the core of NVIDIA's kernel modules from [NVIDIA's source](https://github.com/NVIDIA/open-gpu-kernel-modules) with these patches ([`parts/stages/nvidia-core.sh`](../../parts/stages/nvidia-core.sh)). RPM Fusion's `akmod-nvidia` builds the rest of the modules around it ([`parts/stages/nvidia.sh`](../../parts/stages/nvidia.sh)). The patches apply to `src`: `kernel-open` has to stay the same as in RPM Fusion's package.

| Patch | Why |
| --- | --- |
| `keep-mapped-memory-listed.patch` | When the driver refused to map a piece of graphics memory, it took the whole memory object off its list, even with other parts of it still mapped. Freeing the object later followed pointers that were no longer valid, which crashed the kernel or left the driver locked, and the desktop froze. Games and Blender set it off when graphics memory was nearly full. With the patch, the object only comes off the list when the refused mapping was its first |
| `refuse-split-screen-buffers.patch` | The display reads a buffer as one unbroken stretch of graphics memory, but the driver also accepted buffers split into pieces, and showed whatever else was in memory after the first piece. Xwayland gives X11 apps buffers that may be split, so a fullscreen X11 app could turn into garbage. With the patch, the driver refuses a split buffer and Kestrel draws the window itself. Buffers in one piece still go straight to the screen |

The source always has the version of the driver in RPM Fusion's repository. A build stops when a patch doesn't apply to it, and says so when NVIDIA already has the change and the patch can go.

## Removing a patch

Delete the patch, its row above and its section in [UPSTREAM.md](UPSTREAM.md). The build of the core needs at least one patch, and without any there's no reason to compile it. When the last one goes, remove these too:

- this folder and `parts/stages/nvidia-core.sh`
- the two `nvidia-core` stages and the copy of `/core` in `parts/Containerfile`
- `use_core`, `require_core` and their argument in `parts/stages/nvidia.sh`
- `nvidia-core` and `GCC` in `build.sh`, and `gcc` in `versions.sh`
- the `nvidia` row in `.github/workflows/upstream.yml`
- what the documentation says about it, in `inside/building.md`, `inside/security/keys.md`, `system/nvidia.md` and `os/README.md`

RPM Fusion's package then builds the modules around the core NVIDIA compiled.

## Upstream

`keep-mapped-memory-listed.patch` is [NVIDIA/open-gpu-kernel-modules#1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542) by Bruno Magalhães, which isn't merged yet. [UPSTREAM.md](UPSTREAM.md) has its description.

`refuse-split-screen-buffers.patch` hasn't been sent yet. Its description is in [UPSTREAM.md](UPSTREAM.md) too.
