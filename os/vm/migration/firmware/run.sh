#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
: "${FIRMWARE_VM:?Set FIRMWARE_VM to a stopped VM with the throwaway keys enrolled}"
: "${LUFT_VM_CHECK_IMAGE:?Set LUFT_VM_CHECK_IMAGE to the system image used for the firmware VM}"
: "${KERNEL:?Set KERNEL to the kernel matching the installed modules}"
source os/image/throwaway-keys.sh
throwaway_keys
require_signed_by_keys "$LUFT_VM_CHECK_IMAGE"
tools=$(podman build --quiet --layers --target tools --build-arg "IMAGE=$LUFT_VM_CHECK_IMAGE" \
    --build-arg "KERNEL=${LUFT_IMAGE_NAME:-localhost/luft}-kernel:$FEDORA" os/image/startup)
os/vm/migration/build.sh "$work/root" firmware
cp "$FIRMWARE_VM"/vars.* "$work/"
(cd "$work/root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc | zstd -q -1 -o "$work/boot.img")
cp "$KERNEL" "$work/kernel"
mkdir -p "$work/seed/EFI/BOOT"
podman run --rm --network=none --security-opt label=disable --volume "$work:/work" "$tools" bash -ec '
    cp /usr/lib/efi/shim/*/EFI/fedora/shimx64.efi /work/seed/EFI/BOOT/BOOTX64.EFI
    ukify build --linux=/work/kernel --initrd=/work/boot.img --output=/work/unsigned.efi \
        --cmdline="console=ttyS0 panic=1 quiet gpt luft.migration-vm firmware primary"
'
sbsign --key "$LUFT_SECUREBOOT_KEY" --cert "$LUFT_SECUREBOOT_CERT" \
    --output "$work/seed/EFI/BOOT/grubx64.efi" "$work/unsigned.efi"
sbverify --cert "$LUFT_SECUREBOOT_CERT" "$work/seed/EFI/BOOT/grubx64.efi"
(cd "$work/seed" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) >"$work/seed.img"
cat "$work/seed.img" "$work/boot.img" >"$work/initrd"
truncate -s 1G "$work/drive.raw"
unset DRIVES SECOND ISO SHARE SERIAL
export LUFT_VM="$work" DISK="" HEADLESS=1 NETWORK=0 TPM=0 MEMORY=3072 TIMEOUT=150
boot() {
    export SERIAL="$work/$1.log"
    os/vm/qemu.sh -no-reboot -smbios type=1,product=LuftMigrationTest \
        -drive "file=$work/drive.raw,format=raw,cache=none,if=virtio" ||
        { strings "$SERIAL" | tail -20; exit 1; }
    grep -aF "$2" "$SERIAL" || { strings "$SERIAL" | tail -20; exit 1; }
}
export BIOS=1 INITRD="$work/initrd" APPEND="console=ttyS0 panic=1 quiet luft.migration-vm seed"
boot seed 'Prepared firmware disk'
unset BIOS KERNEL APPEND INITRD
export SECURE_BOOT=1
boot moving 'Interrupting migration at primary entries'
boot resumed 'Verified signed recovery'
