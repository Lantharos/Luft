#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${KERNEL:?Set KERNEL to a VM kernel matching the installed modules}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/root"
mkdir -p "$root"/{proc,sys,dev,run,tmp,state,data,usr/bin,usr/lib64,etc}
ln -s usr/bin "$root/bin"
ln -s usr/lib64 "$root/lib64"
cargo build --release -p luft-migration --example guest
cargo build -p trustd --bin trustctl
cp target/debug/trustctl "$root/bin/"
cp os/vm/migration/init "$root/init"
cp target/release/examples/guest "$root/bin/relocate"
for tool in bash mount umount cryptsetup mkfs.erofs btrfs mkfs.btrfs mkfs.ext4 sfdisk sha256sum sync dd sleep insmod mkdir grep; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in dm_crypt loop erofs overlay; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
(cd "$root" && find . -print0 | cpio --quiet -o -0 -H newc) > "$work/initrd"
truncate -s 768M "$work/drive.raw"
unset DRIVES SECOND ISO SHARE SERIAL
export LUFT_VM="$work" INITRD="$work/initrd" DISK="" BIOS=1 HEADLESS=1 NETWORK=0 TPM=0 MEMORY=3072 TIMEOUT=180
for stage in prepare resume; do
    export APPEND="console=ttyS0 panic=1 quiet luft.migration-vm $stage"
    os/vm/qemu.sh -no-reboot -drive "file=$work/drive.raw,format=raw,cache=none,if=virtio"
    mark="Interrupting migration"
    if [[ "$stage" == resume ]]; then mark="Migration verified"; fi
    grep -F "$mark" "$work/serial.log" || { tail -80 "$work/serial.log"; exit 1; }
done
