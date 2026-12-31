# Disks

Disks shows the drives in your computer and the ones you plug in, and looks after their partitions, formatting, encryption, health and disk images. It can also remove another system and give Luft free space next to it. Using it is described in [the docs](https://docs.luft.computer/apps/disks/).

Changes go through UDisks, and encryption through [trustd](../../../security/README.md). Anything that erases data asks first. Moving a partition is journalled under `~/.local/state/disks/moves`, so an interrupted move is finished the next time Disks sees the drive. The partitions the running system uses can't be changed, except that trustd grows Luft's encrypted storage into the free space right after it.

## Build and run

Install dependencies once from the repository root with `bun install`, then from this folder:

```sh
bun run desktop:dev      # Vite dev server and the native window
bun run check            # svelte-check
bun run desktop:build    # production web build and release binary
bun run desktop:bundle   # release bundle
sabine install --bundle .
```

Installing registers Disks for `.iso` and raw disk image files.

| Argument | Opens |
|----------|-------|
| `disks /run/media/USER/LABEL` | The drive and partition holding that path |
| `disks /dev/sdb` | That drive |
| `disks image.iso` | Write that image to a drive |
| `disks disks-space:///path/to/folder` | What's using space in that folder, with what can be freed when your home folder is inside it |
| `disks disks-system://ID` | Removing that other system, as Settings opens it |
| `disks disks-luft:` | Giving Luft the free space next to it, as Meet Luft opens it on Luft |

On the drive Luft runs from, measuring space walks `/var` and names its parts, and asks the updater's `Space` how much the running, downloaded and older versions of Luft hold, which only root can read. `LUFT_SYSTEM_ROOT` moves the folders that stand for `/sysroot` and `/var` into a test folder.

## Testing

`vm/run.sh` installs Luft on a drive with a Windows-like and a Fedora-like system in a VM, removes both from the installed system, and checks that Luft's storage grew with the account's password and that Luft still starts. It needs Podman, QEMU with KVM, OVMF, swtpm and `localhost/luft-system:45` from `os/image/build.sh`.

## License

MIT. Open Runde and Maple Mono are under the SIL Open Font License, in `packages/web/ui/fonts`.
