#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${KERNEL:?Set KERNEL to a VM kernel matching the installed modules}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/root"
mkdir -p "$root"/{proc,sys,dev,run,tmp,usr/bin,usr/lib64}
ln -s usr/bin "$root/bin"
ln -s usr/lib64 "$root/lib64"
cargo build --profile session -p trustd --bin trustctl
install -s target/session/trustctl "$root/bin/"
gcc -O2 -Wall -Wextra -Werror os/vm/room/load.c -o "$root/bin/load"
for tool in bash btrfs grep insmod mkdir mkfs.btrfs mount rm sleep sync truncate umount; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
xz -dc "$(modinfo -n loop)" >"$root/loop.ko"
install -m 755 os/vm/room/init "$root/init"
(cd "$root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) >"$work/initrd"
unset DRIVES SECOND ISO SHARE SERIAL
export LUFT_VM="$work" INITRD="$work/initrd" DISK="" BIOS=1 HEADLESS=1 NETWORK=0 TPM=0 MEMORY=3072 TIMEOUT=1200
export APPEND="console=ttyS0 panic=1 quiet luft.room-vm ${1:-}"
truncate -s 48G "$work/drive.raw"
os/vm/qemu.sh -no-reboot -device virtio-blk-pci,drive=room -drive \
    "file=$work/drive.raw,format=raw,cache=none,if=none,id=room,discard=unmap,detect-zeroes=unmap,throttling.bps-total=1500000000"
cat "$work/serial.log"
grep -qF "Room checked" "$work/serial.log"
