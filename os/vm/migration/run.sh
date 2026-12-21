#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${KERNEL:?Set KERNEL to a VM kernel matching the installed modules}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/root"
os/vm/migration/build.sh "$root" account
(cd "$root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) > "$work/initrd"
truncate -s 768M "$work/drive.raw"
unset DRIVES SECOND ISO SHARE SERIAL
export LUFT_VM="$work" INITRD="$work/initrd" DISK="" BIOS=1 HEADLESS=1 NETWORK=0 TPM=0 MEMORY=3072 TIMEOUT=480
sector=${SECTOR_SIZE:-512}
[[ "$sector" == 512 || "$sector" == 4096 ]]
for stage in journal prepare clear entries backup primary finish rotate import activate verify; do
    export APPEND="console=ttyS0 panic=1 quiet luft.migration-vm $stage"
    if [[ "$stage" != verify ]]; then APPEND+=" gpt"; fi
    os/vm/qemu.sh -no-reboot -drive "file=$work/drive.raw,format=raw,cache=none,if=none,id=system" \
        -device "virtio-blk-pci,drive=system,logical_block_size=$sector,physical_block_size=$sector"
    case "$stage" in
        journal) mark="Interrupting migration at journal" ;;
        prepare) mark="Interrupting migration at halfway" ;;
        clear) mark="Interrupting migration at clearing the front" ;;
        entries) mark="Interrupting migration at backup entries" ;;
        backup) mark="Interrupting migration at backup header" ;;
        primary) mark="Interrupting migration at primary entries" ;;
        finish) mark="Interrupting migration at completed table" ;;
        rotate) mark="Interrupting migration after key change initialization" ;;
        import) mark="Interrupting migration after releasing home data" ;;
        activate) mark="Interrupting first sign-in after adding the home password slot" ;;
        verify) mark="Migration verified" ;;
    esac
    grep -F "$mark" "$work/serial.log" || { tail -80 "$work/serial.log"; exit 1; }
done
