# QEMU patches

The image build rebuilds Fedora's qemu package with these patches ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the newest version in Fedora's repositories. Its packages are offered as a local repository while the image installs its packages, so they replace Fedora's as a set. The ones the image leaves out are published for [system packages](https://docs.luft.computer/inside/system/system-packages/#lufts-qemu) that need them, such as libvirt.

| Patch | Why |
| --- | --- |
| `reset-scanouts-in-main-loop.patch` | A machine with 3D graphics that rebooted or reset its graphics card while Terrarium showed it took QEMU down: the reset replaced the screen without a GL context, and the D-Bus display aborted on the texture it couldn't make |
| `screendump-gl-scanouts.patch` | Screenshots and thumbnails of a machine drawing with the graphics card failed, because QEMU's screen dump only reads the screen QEMU draws itself. With the patch, the D-Bus display reads the GPU's screen back in QEMU's own GL context. Opening a second display connection for it instead would take the screen away from Terrarium, since QEMU serves one peer at a time |
| `private-readonly-discard.patch` | Machines started from a warm template map the template's memory read-only and privately, so pages none of them change stay shared. When the guest frees a page, QEMU's balloon and free page reporting discard it, but QEMU refused to discard memory backed by a read-only file, so those machines never gave memory back. With the patch, discarding such memory drops the machine's private copy of the page, which then reads as the template's again |
| `migrate-skip-holes.patch` | A machine's memory is a memfd that only takes pages as the guest touches them. Saving it for sleep or a snapshot read every page, which filled every hole, so a machine with 40 GB of address space briefly took 40 GB while it went to sleep. With the patch, QEMU leaves holes out of the save the way it leaves out memory virtio-mem unplugged |

The patches are against QEMU 11.1.3, the version Fedora 45 ships. The graphics ones apply to main as well.

## Upstream

None is submitted yet. [UPSTREAM.md](UPSTREAM.md) has their descriptions.
