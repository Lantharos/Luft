# NVIDIA patches

The image builds the core of NVIDIA's kernel modules from [NVIDIA's source](https://github.com/NVIDIA/open-gpu-kernel-modules) with this patch ([`parts/stages/nvidia-core.sh`](../../parts/stages/nvidia-core.sh)). RPM Fusion's `akmod-nvidia` builds the rest of the modules around it ([`parts/stages/nvidia.sh`](../../parts/stages/nvidia.sh)). The patches apply to `src`: `kernel-open` has to stay the same as in RPM Fusion's package.

| Patch | Why |
| --- | --- |
| `keep-mapped-memory-listed.patch` | When the driver refused to map a piece of graphics memory, it took the whole memory object off its list, even with other parts of it still mapped. Freeing the object later followed pointers that were no longer valid, which crashed the kernel or left the driver locked, and the desktop froze. Games and Blender set it off when graphics memory was nearly full. With the patch, the object only comes off the list when the refused mapping was its first |

The source always has the version of the driver in RPM Fusion's repository. A build stops when a patch doesn't apply to it, and says so when NVIDIA already has the change and the patch can go.

## Upstream

`keep-mapped-memory-listed.patch` is [NVIDIA/open-gpu-kernel-modules#1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542) by Bruno Magalhães, which isn't merged yet. [UPSTREAM.md](UPSTREAM.md) has its description.
