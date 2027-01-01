# Security

Luft's device security services. **trustd** adds Luft's Secure Boot key to shim, keeps shim and SushiBoot up to date, keeps people's homes and the computer's settings in encrypted storage that their passwords and the TPM open, and encrypts or decrypts other drives in place; Settings shows it on its Security page and `trustctl` from the command line. **portguard** decides which new USB and Thunderbolt devices may connect: none but plain keyboards and mice, and the security keys and card readers people sign in with, while the screen is locked, and, if chosen, no drives or only devices someone trusted. **shield** keeps devices on the network from connecting to the computer, except to the apps people allowed, on home networks or everywhere. **remoted** turns SSH on and off for Settings, with Luft's defaults, and changes who may sign in and with which keys. **luft-sign-in** signs people in and confirms administrators with security keys and smart cards. **appguard** keeps the apps an organization blocked from running for anyone but administrators, and kiosk and one-app accounts to the apps they're allowed.

How the pieces protect the computer is in [Security](https://docs.luft.computer/inside/security/keys/), boot and recovery in [Boot and recovery](https://docs.luft.computer/inside/system/boot/), and what people see on [the Security page](https://docs.luft.computer/system/security/).

| Crate | Builds |
| --- | --- |
| `crates/trust` | `trustd` and `trustctl` |
| `crates/firewall` | `shield` |
| `crates/usb` | `portguard` and `portguard-early`, which applies the mode in the startup image |
| `crates/remote-login` | `remoted` and `remoted-generator` |
| `crates/sign-in` | `luft-sign-in` and `pam_luft_sign_in.so` ([how it works](https://docs.luft.computer/inside/security/sign-in/)) |
| `crates/apps` | `appguard` ([how it works](https://docs.luft.computer/inside/organizations/policy/#blocking-apps)) |

## Build

`bun os/image/parts/components/install.ts DESTDIR security` builds the services and stages their files the way the [Luft image](../os/README.md) installs them, as `image.toml` lists them. [os/vm](../os/README.md#try-it-in-a-vm) starts the image with Secure Boot and a TPM, which covers key enrollment, the startup and TPM unlock. `vm/apps/run.sh`, `vm/firewall/run.sh`, `vm/remote-login/run.sh`, `vm/sign-in/run.sh` and `vm/usb/run.sh` check blocked apps, the firewall, remote login, signing in with keys and cards, and USB protection in a VM with SELinux enforcing. The firewall check keeps `/usr` read-only, as on an installed Luft, so the image's own Post opens its port while a stand-in in Kestrel's unit is refused.

## trustctl

All commands need root.

| Command | Does |
| --- | --- |
| `trustctl status` | Shows Secure Boot, the TPM, the key, the startup and the disk |
| `trustctl secure-boot enroll [--state DIR]` / `cancel` | Asks shim to trust Luft's key at the next restart, or withdraws that. `--state` keeps the request in a system that hasn't started yet, as Install Luft does |
| `trustctl secure-boot remove-others` / `keep-others` | Asks shim to remove keys added from elsewhere at the next restart, or withdraws that |
| `trustctl anti-cheat` | Checks what games with anti-cheat look for ([details](https://docs.luft.computer/inside/security/hardening/#games-with-anti-cheat)) |
| `trustctl startup install [--esp DIR]` | Puts shim and SushiBoot on the EFI system partition and makes Luft the firmware's boot entry |
| `trustctl encryption initialize-machine` / `provision-home` / `require-trusted-startup` | What Install Luft uses to encrypt this computer's storage, make the first home and link the TPM ([details](https://docs.luft.computer/inside/security/encrypting/)) |
| `trustctl encryption reset-login` / `replace-personal-key` | Sets a new password with someone's recovery key, or gives them a new recovery key |
| `trustctl system-disk continue` | Removes what Meet Luft put on the drive to install Luft from |
| `trustctl system-disk erase` | Erases everything people keep on this computer at the next restart, and leaves it to its next owner |

## D-Bus

| Name | Interface file | Polkit actions |
| --- | --- | --- |
| `com.lantharos.Trust1` | `data/trust/com.lantharos.Trust1.xml` | `com.lantharos.trust.*` |
| `com.lantharos.UsbProtection1` | `data/usb/com.lantharos.UsbProtection1.xml` | `com.lantharos.usb-protection.*` |
| `com.lantharos.Firewall1` | `data/firewall/com.lantharos.Firewall1.xml` | `com.lantharos.firewall.*` |
| `com.lantharos.RemoteLogin1` | `data/remote-login/com.lantharos.RemoteLogin1.xml` | `com.lantharos.remote-login.*` |
| `com.lantharos.SignIn1` | `data/sign-in/com.lantharos.SignIn1.xml` | `com.lantharos.sign-in.*` |

Reading state is open to everyone. USB protection asks an administrator at the computer before a device nobody trusted connects, and the firewall asks the person at the computer to confirm before an app is allowed or a network becomes a home network. Showing a drive's recovery key asks every time, and confirming that a version started is allowed for the active session. Other drives are on `com.lantharos.Trust1.Drives` at the same object, where `AllowChanges` asks once for everything an app does to them until it leaves the bus.
