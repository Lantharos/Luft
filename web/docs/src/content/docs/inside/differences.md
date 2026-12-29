---
title: How Luft is different
description: What Luft does its own way compared with other Linux distributions, and where each part is explained.
---

Luft starts from Fedora's packages, then builds almost everything people touch itself. This page goes through the parts that work differently from a usual distribution, each linking to the page that explains it.

| | A usual distribution | Luft |
| --- | --- | --- |
| The system | Packages installed and upgraded one by one on the computer | One signed [bootc](https://bootc-dev.github.io/bootc/) image, sealed by its composefs digest and swapped whole on update ([How Luft fits together](/inside/architecture/#the-image)) |
| Added software | Installed into the root file system | Merged over the sealed image as a system extension, rebuilt for every version ([System packages](/inside/system/system-packages/)) |
| Starting up | GRUB and Plymouth | SushiBoot, Luft's own boot menu signed with Luft's key, and Sushi, which keeps the firmware logo until the login screen ([Boot and recovery](/inside/system/boot/)) |
| Encryption | One passphrase for the disk at every start | Each account's files are encrypted from the start and open with its owner's password at the login screen ([Encrypted homes and drives](/inside/security/encrypting/)) |
| The desktop | GNOME, KDE or another upstream desktop | [Kestrel](https://github.com/Lantharos/Kestrel), Luft's own compositor written on Vulkan, and [Roof](https://github.com/Lantharos/Roof), its desktop, lock screen and login screen built with [Adler](/build/adler/) ([The session](/inside/desktop/kestrel/), [The Vulkan compositor](/inside/desktop/vulkan-compositor/)) |
| Apps | GTK or Qt apps, each bundling or linking its toolkit | Sabine apps: Svelte on a Rust native side, on one web runtime the image ships ([Writing a Luft app](/build/writing-apps/)) |
| Apps from elsewhere | Flatpak, or packages with full access | Flatpak, and AppImages in Luft's own sandbox that the rest of the system treats like Flatpaks ([App sandbox](/build/sandbox/app-sandbox/)) |
| Telling programs apart | Anything running as you is you | Sandboxed apps and Luft's own programs are recognized by what they can't fake ([Who an app is](/inside/security/identity/)) |
| Secrets | GNOME Keyring or KWallet | Luft Keyring, which decides per app who may read what ([Luft Keyring](/inside/security/keyring/)) |
| Talking to the desktop | The desktop's own D-Bus API | `com.lantharos.*` services, and Wayland protocols of Luft's own for things like glass and alerts ([D-Bus interfaces](/build/dbus/), [Alerts](/build/alerts/)) |
| State | Written anywhere in `/etc` | Kept in `/var`, so going back to an older version never loses it ([Where state lives](/inside/architecture/#where-state-lives)) |
| Organizations | Configuration management on top | Policy files read by every service, and an organization's own signed Luft built on Luft's ([How policy is enforced](/inside/organizations/policy/), [How organization images work](/inside/organizations/images/)) |

Everything is built from one repository, [Lantharos/Luft](https://github.com/Lantharos/Luft), and every name is in the `com.lantharos` namespace.
