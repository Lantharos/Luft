# Sushi

Sushi is Luft's boot splash, in place of Plymouth. It keeps the firmware logo on screen from power-on to the login screen, asks for the recovery key or passphrase of a drive that needs one, explains why Luft couldn't start, and brings the logo back at shutdown, without the screen going black or showing text in between. SushiBoot, in the same folder, is the UEFI boot menu Luft starts through.

How shim, SushiBoot, the signed startup images and the TPM fit together is in [Boot and recovery](https://docs.luft.computer/inside/system/boot/).

| Crate | Role |
| --- | --- |
| `sushi-scene` | The scene every stage draws (logo, spinner, prompts, text). `no_std`, shared with SushiBoot |
| `sushi` | DRM/KMS, console and keyboard, password requests, control socket |
| `sushid` | The splash |
| `sushictl` | Controls `sushid` and shows the screen for when Luft can't start |
| `sushi-rescue` | Signs people in to Rescue |
| `sushiboot` | The boot menu |

`data/` holds the systemd units, the dracut module, the driver list and the default configuration. `vm/run.sh` checks in a VM that Luft starts without a display and lights one plugged in later.

## Build

```sh
make build   # release build, including SushiBoot
make check   # rustfmt, clippy for Linux and UEFI, tests
```

The VM used to test boots and hand-overs is described in [Testing](https://docs.luft.computer/inside/testing-vms/#virtual-machines).

Its configuration, `sushictl` and SushiBoot's menu and entries are in [SushiBoot](https://docs.luft.computer/inside/system/boot/#sushiboot).

## License

GPL-3.0-or-later
