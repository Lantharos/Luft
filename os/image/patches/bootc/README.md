# bootc patches

The image build rebuilds Fedora's bootc package with these patches ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the version in the base image, or of 1.17.5 while the base image has an older one. The source comes from Fedora's build system, which keeps every version after the repositories move on.

| Patch | Why |
| --- | --- |
| `boot-counting.patch` | A version that's staged next to the running one gets its boot entry named with the tries in `/usr/lib/kernel/tries` (or `/etc/kernel/tries`), in the Boot Loader Specification's boot counting format, so SushiBoot goes back to the version before when it never reaches the login screen ([details](https://docs.luft.computer/inside/system/boot/#when-an-update-doesnt-start)) |
| `follow-same-root.patch` | A release is a tested nightly published again, with the same root file system. Switching to it from that nightly, or updating to it, made bootc refuse an image with the running version's fs-verity digest, so the computer kept following the nightly. Now the running version follows the new reference instead, and its boot entry takes the new image's version, so SushiBoot shows it right away |
| `grub-started.patch` | Until shim trusts Luft's key, Luft starts through Fedora's signed GRUB ([details](https://docs.luft.computer/inside/system/boot/#before-lufts-key-is-trusted)), which names itself in `LoaderInfo`. bootc took that for a GRUB system and looked for GRUB's configuration, so `bootc status` failed on those starts, and with it updates and the version in Settings. A GRUB with no GRUB directory next to the Boot Loader Specification entries now counts as starting those entries, as it does |
| `image-version.patch` | The boot entry bootc writes for each version's startup image carries the image's version, the one `bootc status` shows, instead of the startup image's `VERSION_ID`. SushiBoot shows it in its menu, so a release can be a nightly renamed without new layers |

The patches are against bootc 1.17.5, and the build applies them in reverse alphabetical order. A change that a bootc release carries needs no patch, and without patches the stage isn't needed.

## Upstream

`grub-started.patch` is [bootc-dev/bootc#2646](https://github.com/bootc-dev/bootc/pull/2646), which bootc 1.17.7 carries. It goes once Fedora has built that version.

`image-version.patch` is proposed in [bootc-dev/bootc#2792](https://github.com/bootc-dev/bootc/pull/2792) and `boot-counting.patch` in [bootc-dev/bootc#2793](https://github.com/bootc-dev/bootc/pull/2793).

`follow-same-root.patch` stays here: bootc refuses a switch to the running root [on purpose](https://github.com/bootc-dev/bootc/issues/2756). [bootc-dev/bootc#2779](https://github.com/bootc-dev/bootc/pull/2779) adds `bootc switch --mutate-in-place` for it, which changes the reference that's followed but keeps the old image's version in `bootc status` and the boot entry.
