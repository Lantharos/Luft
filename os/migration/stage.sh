#!/usr/bin/bash
set -euo pipefail
umask 077
export PATH=/usr/sbin:/usr/bin

[[ $EUID == 0 && $# == 6 ]] || {
    echo 'Usage: stage.sh MOUNT SIZE_MIB OCI_ARCHIVE ARCHIVE_SHA256 TARGET_IMAGE STAGER' >&2
    exit 1
}
state=$(realpath -e "$1")
size=$2
archive=$(realpath -e "$3")
digest=$4
target=$5
stager=$6
[[ $size =~ ^[1-9][0-9]{3,6}$ && $digest =~ ^[0-9a-f]{64}$ ]]
[[ $target == ghcr.io/lantharos/luft:* && $archive != *:* ]]
[[ -f "$archive" && $(stat -c %u "$archive") == 0 ]]
[[ $(stat -c %u "$state") == 0 && -z $(find "$state" "$archive" -maxdepth 0 -perm /022 -print -quit) ]]
[[ $(findmnt -nro FSTYPE,FSROOT --mountpoint "$state") == 'btrfs /' ]]
source=$(findmnt -nro SOURCE --mountpoint "$state")
[[ $(lsblk -ndro TYPE "$source") =~ ^(crypt|part)$ ]]
for output in "$state/public.img" "$state/startup.img"; do
    [[ ! -e "$output" && ! -L "$output" ]]
done
verify() {
    [[ $(sha256sum -- "$archive") == "$digest  $archive" ]] || {
        echo 'Image archive does not match the authorized digest' >&2
        exit 1
    }
}
verify
work=$(mktemp -d "$state/.staging.XXXXXXXX")
root="$work/root"
image="$work/disk"
disk=
cleanup() {
    local status=0
    if mountpoint -q "$root"; then umount "$root" || status=1; fi
    if [[ -n $disk ]]; then losetup -d "$disk" || status=1; fi
    rm -f "$image" "$work/public" "$work/efi"
    rmdir "$root" "$work" 2>/dev/null || true
    return "$status"
}
mkdir "$root"
trap cleanup EXIT
truncate -s "$((size + 1026))M" "$image"
printf 'label: gpt\nsize=1G,type=uefi\nsize=%sM,type=4f68bce3-e8cd-4db1-96e7-fbcaf984b709\n' "$size" | sfdisk -q "$image"
disk=$(losetup --find --show --partscan "$image")
udevadm wait --timeout=30 "${disk}p1" "${disk}p2"
mkfs.vfat -F32 -n EFI "${disk}p1"
mkfs.btrfs -q -K -L luft "${disk}p2"
mount -o compress=zstd:1,noatime "${disk}p2" "$root"
uuid=$(blkid -s UUID -o value "${disk}p2")
[[ -n "$uuid" ]]
bootc install to-filesystem --composefs-backend --skip-fetch-check --skip-finalize \
    --source-imgref="oci-archive:$archive" --target-imgref="$target" \
    --root-mount-spec="UUID=$uuid" "$root"
"$stager" accounts "$state" "$root"
umount "$root"
p1_start=$(<"/sys/class/block/${disk##*/}p1/start")
p2_start=$(<"/sys/class/block/${disk##*/}p2/start")
[[ $(blockdev --getsize64 "${disk}p1") == $((1 << 30)) ]]
[[ $(blockdev --getsize64 "${disk}p2") == $((size << 20)) ]]
blockdev --flushbufs "${disk}p1"
blockdev --flushbufs "${disk}p2"
losetup -d "$disk"
disk=""
extract() {
    local start=$1 output=$2 expected=$3
    "$stager" reflink "$image" $((start * 512)) "$expected" "$work/$output"
    [[ $(stat -c %s "$work/$output") == "$expected" ]]
    sync "$work/$output"
}
extract "$p1_start" efi $((1 << 30))
extract "$p2_start" public $((size << 20))
ln "$work/efi" "$state/startup.img"
ln "$work/public" "$state/public.img"
rm "$work/efi" "$work/public"
sync -f "$state"
