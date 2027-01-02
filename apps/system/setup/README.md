# Install Luft

Install Luft puts Luft on a computer from the USB stick or from Meet Luft, on a whole drive, next to Windows or in free space, and sets the computer up the first time it starts. It runs in Kestrel's setup mode: one window over the blurred wallpaper, with no taskbar. The steps are described in [Install from a USB stick](https://docs.luft.computer/start/usb-stick/), and what happens underneath in [Installing Luft](https://docs.luft.computer/inside/system/installing/).

![Sharing a drive with Windows](../../../web/docs/src/assets/shots/setup-alongside.webp)

## Parts

| Folder | What it is |
| --- | --- |
| `adler` | The setup window, written with [Adler](https://docs.luft.computer/build/adler/) and [Kontur](https://github.com/Lantharos/Kontur), and the commands it calls in `adler/backend` |
| `desktop` | The library behind them: regional settings, NetworkManager, the installer, trustd, sign-in and organizations |
| `installer` | `installer`, the system service that partitions, copies and configures (`com.lantharos.Installer1`) |
| `contract` | The survey, install plan and regional settings the setup window and `installer` exchange, shared by both |

## Build and run

The window is one of the programs in [apps/native](../../native/README.md), which says what to check out and install first:

```sh
cd apps/native
bun run preview setup
cargo build --release --manifest-path ../system/setup/installer/Cargo.toml
```

After changing a command in `adler/backend`, `ADLER_BINDINGS=write cargo run --bin setup` writes `adler/commands.ts` again.

The window and `installer` ship in Luft's image; the installer's D-Bus, systemd, polkit and SELinux files are in `installer/data`.

## Testing

`cargo test` in `installer` covers the partition layout, the files written into the new system and reading Windows from an NTFS image; changing Windows is tested in [packages/system/windows](../../../packages/system/windows/README.md).

```sh
installer/vm/run.sh
```

installs for real in a VM: onto an empty drive, into free space, and next to a Windows-like drive with a small EFI system partition, then checks the new account, the first sign-in, that Windows' files stay, and that every installed drive starts. It needs Podman, QEMU with KVM, OVMF and `localhost/luft-system:45` from `os/image/build.sh`. `LUFT_STICK_IMAGE=nvidia` checks the NVIDIA image instead.
