# Disks

Disks shows the drives in your computer and the ones you plug in, and looks after their partitions, formatting, encryption, health and disk images. It can also remove another system and give Luft free space next to it. Using it is described in [the docs](https://docs.luft.computer/apps/disks/).

Changes go through UDisks, and encryption through [trustd](../../../security/README.md). Anything that erases data asks first. Moving a partition is journalled under `~/.local/state/disks/moves`, so an interrupted move is finished the next time Disks sees the drive. The partitions the running system uses can't be changed, except that trustd grows Luft's encrypted storage into the free space right after it.

## Build and run

The interface is in `adler`, and the commands it gives to the drives are in `adler/backend`. `desktop` is the library that talks to UDisks and trustd, moves partitions, copies images and measures space. [`apps/native`](../../native) builds them:

```sh
cd ../../native
bun install
bun run preview disks
```

After a change to a command, a topic or a message, `ADLER_BINDINGS=write cargo run --bin disks` writes `adler/commands.ts` again.

It shows this computer's own drives, and what you do to them really happens.

| Folder in `adler` | Holds |
| --- | --- |
| `drive`, `map` | A drive's page, and its partitions with what can be done to them |
| `editor` | The plan for changing partitions |
| `dialogs` | Formatting, encryption, images, health and other systems |
| `space` | What's using space |
| `state` | What's shown, what Disks was opened with, and the work that's being done |
| `backend` | The commands, and what the interface follows |

Disks opens `.iso` and raw disk image files.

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
