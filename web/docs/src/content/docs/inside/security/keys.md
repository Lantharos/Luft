---
title: Keys, signatures and the build
description: Which keys sign what in Luft, what the build trusts, and how downloads are checked.
sidebar:
  order: 1
---

Everything that runs on a Luft computer before the desktop, and the system itself, is signed when it's built and never on the computer. Three keys and one signing identity cover it, each kept apart so that losing one doesn't give away what the others protect. [Cryptography](/inside/security/cryptography/) lists the algorithm behind each, and which of them hold against a quantum computer.

## The Secure Boot key

Luft's Secure Boot key signs SushiBoot, every startup image and NVIDIA's kernel modules. Its certificate ships in every image as `/usr/share/luft/secure-boot/luft.der`. Shim trusts it once someone at the computer confirms it on shim's key enrollment screen, [the blue screen](/start/first-start/#the-blue-screen) of the first start. Until then the computer starts through Fedora's GRUB, as [Boot and recovery](/inside/system/boot/) describes.

The key is RSA 2048, and Luft is moving to an RSA 4096 one. While it does, every image also ships the new key's certificate as `/usr/share/luft/secure-boot/luft-next.der`, and SushiBoot and the startup image carry a second signature made with it, after the first. Shim starts a file when any of its signatures is by a key it trusts, so a computer that only trusts the current key starts exactly as before, and measures the same into the TPM. Install Luft asks shim for both keys on the one blue screen. A computer that already trusts the current key is asked for the new one only when someone starts that in Settings or with `trustctl secure-boot enroll`, so a blue screen never appears on its own. NVIDIA's modules can only carry one signature and stay with the current key until it's retired. [Boot and recovery](/inside/system/boot/#moving-to-a-new-key) has the steps.

A startup image holds the kernel, the initramfs and the command line in one signed file. The command line names the exact system it belongs to by its composefs digest, and every file of that system is checked against the digest with fs-verity as it's read. A signed startup image therefore never starts a changed system, and there is nothing to sign again when Luft updates: a new version comes with its own startup image.

## The TPM policy key

A second key signs the TPM policy of each startup image, which is what [trusted startup](/inside/security/encryption/) goes by: the TPM opens the encrypted storage for that image and no other. Keeping it apart from the Secure Boot key means a leaked Secure Boot key alone can't make a startup image the TPM would accept. The policy key comes in generations, so older images can be cut off, or the key made stronger, without cutting off the version an update would go back to; [Trusted startup and the TPM](/inside/security/encryption/#older-signed-startup-images) explains how. Each image ships the public half of every generation it's signed with in `/usr/lib/luft/pcr-keys`.

The policy key is RSA because systemd checks these signatures in the TPM as RSA with SHA-256 and nothing else. Generation 2 is RSA 2048, which every TPM 2.0 has. Generation 3 is RSA 3072, which only newer TPMs take, so images are signed with both, and each computer goes by the strongest one its TPM can check.

## System images

Every image pushed to `ghcr.io/lantharos/luft` is signed twice, by digest:

- With Luft's image key, an ECDSA P-384 key pair in cosign's format. The public half ships as `/usr/share/pki/containers/luft.pub`, and `/etc/containers/policy.json` requires a signature by it for every tag of `ghcr.io/lantharos/luft`. bootc reads the policy whenever it fetches the system, so updates, `bootc upgrade` and `bootc switch` refuse an image that isn't signed by it, and Settings says the update isn't signed with the key the computer trusts.
- Without a key, through sigstore: cosign gets a short-lived certificate naming the workflow that built the image, `image.yml` for a nightly or `release.yml` for a release, on `main`, and the signature is recorded in sigstore's public transparency log. Computers don't check this one. It makes every image the workflows ever signed visible to anyone, and an image signed with a stolen image key outside those workflows has no entry.

Each entry in the policy's list for `ghcr.io/lantharos/luft` is a signature the image must have, so a second key becomes required by adding a second `sigstoreSigned` entry. That is how an ML-DSA signature will be added next to the P-384 one once podman can check them.

The policy arrives with the image, so a computer accepts its first signed image from a version that had none, and refuses unsigned ones from then on. Install Luft installs from the image on the USB stick, which is checked against the same key before the stick is built.

To check an image yourself, against the key and against the log:

```sh
cosign verify --insecure-ignore-tlog=true ghcr.io/lantharos/luft:1-nightly \
  --key https://raw.githubusercontent.com/Lantharos/Luft/main/os/image/files/usr/share/pki/containers/luft.pub

cosign verify ghcr.io/lantharos/luft:1-nightly \
  --certificate-identity https://github.com/Lantharos/Luft/.github/workflows/image.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

For a release, the identity names `release.yml` instead.

## What the build trusts

- **Fedora.** Each build resolves `quay.io/fedora/fedora-bootc` to a digest once and copies its x86-64 image, unchanged, to `ghcr.io/lantharos/luft-cache`. Every part is built on exactly that copy by digest, so a build run again still finds it after Fedora has dropped it, and the image's `org.opencontainers.image.base.name` label records it. Fedora doesn't sign the base image, so committing the digest would prove nothing more. Packages come from Fedora's and RPM Fusion's repositories with their signatures checked. The sources of the packages Luft patches and rebuilds, such as bootc and QEMU, come from Koji's signed copies and are checked against Fedora's key before they're unpacked.
- **NVIDIA's source.** The core of NVIDIA's kernel modules is compiled from the tag of the driver's version in NVIDIA's own GitHub repository. The layer around it is in that source and in RPM Fusion's signed package of the same driver, and the build stops unless both copies are the same. Luft's patches go on after that check. That ties the source to the driver, but not the core's own files, which only NVIDIA's repository has. NVIDIA signs its tags, but several people take turns with keys that change and aren't all published, so the build doesn't check those signatures. A core that's built is kept, so moving the tag later doesn't change it.
- **Tools and downloads.** `os/versions.env` pins Bun by version and checksum, and the images the build runs in by digest. CEF is pinned in `os/image/parts/cef.lock` by version and SHA-256. Helium is checked against its publisher's signature, the cursors against a committed checksum, Zypak is fetched at a commit and Sabine at a tag.
- **Parts.** Each part pushed to `ghcr.io/lantharos/luft-parts` is signed without a key by the workflow that built it. A build only reuses a part whose signature names that workflow, and pulls it by the digest it checked. Anything else under the same tag counts as missing and is built again. The Sabine CLI and NVIDIA's core kept there are signed and checked the same way. The CLI is built once for each Sabine tag and Fedora release, on the Fedora image of the night it was first needed, and the web runtime part ships that build.
- **The Secure Boot key** is only mounted into build steps without network access: one signs SushiBoot, one the startup image and one NVIDIA's modules. The modules are built first, without any key, in stages that download and compile NVIDIA's code. A separate, clean stage that holds only Fedora's kernel headers signs what they produced.

Signing only happens in builds from `main`. Builds anywhere else, including your own, make throwaway keys. An organization that runs its own Luft signs its builds with keys of its own, as [Building and rolling out your own Luft](/organizations/your-own-luft/) describes.

## Downloads

USB sticks, their descriptions and Luft's QEMU packages are published on get.luft.computer:

| Path | Holds |
| --- | --- |
| `nightly/luft-VERSION.iso` | The three newest nightly sticks, such as `luft-1.1-nightly.21.iso` |
| `1/luft-VERSION.iso` | Stable releases |
| `…/latest.json` | The newest stick in that folder: its `path`, `name`, `version`, `size` and `sha256` |
| `…/notes/VERSION.json` | That version's changelog |
| `packages/qemu/…` | [The QEMU packages the image leaves out](/inside/system/system-packages/#lufts-qemu), signed with a key made for each build |

Every stick has a `.sha256` next to it, signed twice, with Ed25519 in `.sha256.ed25519.sig` and with ML-DSA-65 in `.sha256.ml-dsa-65.sig`. A checksum only counts when both signatures hold, so a forger would have to break both: ML-DSA-65 stands against quantum computers, and Ed25519 against flaws not yet found in a newer algorithm. The public halves are on luft.computer as [`luft-iso-ed25519.pem`](https://luft.computer/keys/luft-iso-ed25519.pem) and [`luft-iso-ml-dsa-65.pem`](https://luft.computer/keys/luft-iso-ml-dsa-65.pem), and [Making a USB stick](/start/usb-stick/#downloading-luft) shows how to check them with OpenSSL 3.5 or newer.

Meet Luft has the key built in. It only accepts a checksum file that names the exact file it downloads, so an older or different stick can't be passed off as the one it asked for, and it refuses a download without both signatures. A stick picked with **Use an ISO I already have** is the person's own choice and isn't checked.

Each `latest.json` is signed with a second key the same way, in `latest.json.ed25519.sig` and `latest.json.ml-dsa-65.sig`, and names its own folder and file in `path`, such as `nightly/latest.json`, so a nightly can't be offered as a release. Meet Luft refuses a description without both signatures, and remembers the newest version each folder offered, so it also refuses one naming an older build than it has seen.

A notes file holds the `version`, the `previous` one in its folder, the changelog in `notes` as sections with an `area` (`desktop`, `apps`, `system` or `installing`), a `title` and their `changes`, and for a release the `nightly` it came from. The image carries its changelog in its `com.lantharos.release-notes` label too, for when Settings can't reach get.luft.computer.

Meet Luft's own downloads are listed with their checksums in schelf.store's `SHA256SUMS`.
