# QEMU patches

The image build rebuilds Fedora's qemu package with these patches ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the newest version in Fedora's repositories. Its packages are offered as a local repository while the image installs its packages, so they replace Fedora's as a set.

| Patch | Why |
| --- | --- |
| `private-readonly-discard.patch` | Machines started from a warm template map the template's memory read-only and privately, so pages none of them change stay shared. When the guest frees a page, QEMU's balloon and free page reporting discard it, but QEMU refused to discard memory backed by a read-only file, so those machines never gave memory back. With the patch, discarding such memory drops the machine's private copy of the page, which then reads as the template's again |

The patch is against QEMU 11.1.3, the version Fedora 45 ships. It isn't upstream yet.
