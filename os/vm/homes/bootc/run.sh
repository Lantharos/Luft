#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${KERNEL:?Set KERNEL to the VM kernel matching installed modules}"
: "${LUFT_VM_CHECK_IMAGE:?Set LUFT_VM_CHECK_IMAGE to a locally sealed test image}"
work=${LUFT_VM:-"${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/sign-in-bootc"}
mkdir -p "$work"
work=$(realpath "$work")
[[ ! -e "$work/install.qcow2" ]] || { echo "Use an empty LUFT_VM for a new installation" >&2; exit 1; }
id=$(podman image inspect --format '{{.Id}}' "$LUFT_VM_CHECK_IMAGE")
podman run --rm --network=none "$id" bash -ec '
    test -n "$(find /boot/EFI/Linux -name "*.efi" -print -quit)"
    cd /usr/lib/systemd/system
    test -L getty.target.wants/serial-getty@ttyS0.service
    grep -qx ExecCondition= serial-getty@ttyS0.service.d/luft-vm.conf
' || { echo "Build a sealed test image with os/vm/homes/seal.sh" >&2; exit 1; }
here=os/vm/homes/bootc
scratch=$(mktemp -d)
cleanup() {
    rm -rf "$scratch"
    if [[ -n ${temporary_media:-} ]]; then rm -rf "$temporary_media"; fi
}
temporary_media=
trap cleanup EXIT
if [[ -n ${LUFT_BOOTC_MEDIA:-} ]]; then
    media=$LUFT_BOOTC_MEDIA
    mkdir -p "$media"
else
    cache="${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm"
    mkdir -p "$cache"
    temporary_media=$(mktemp -d "$cache/bootc.XXXXXXXX")
    media=$temporary_media
fi
media=$(realpath "$media")
exec 9>"$media/media.lock"
flock -n 9
if [[ ! -f "$media/$id.oci" ]]; then
    podman save --quiet --format oci-archive --output "$media/$id.partial" "$id"
    mv "$media/$id.partial" "$media/$id.oci"
fi
root="$scratch/root"
mkdir -p "$root"/{bin,lib64,sys,proc,target,dev,run}
install -m755 "$here/init" "$root/init"
install -m755 "$here/install" os/vm/guest/queue-key.sh "$root/"
install -m644 "$here/luft-bootc-setup.service" "$root/"
size=48G
if [[ ${OFFLINE:-0} == 1 ]]; then
    [[ -z ${MIGRATION_UKI:-} && -s ${FIRMWARE_VM:?}/queued-keys ]]
fi
if [[ -n ${MIGRATION_UKI:-} || ${OFFLINE:-0} == 1 ]]; then
    size=30G
    install -m755 target/release/{luft-migration,luft-stage} os/migration/stage.sh "$here/conversion" "$root/"
    if [[ -n ${MIGRATION_UKI:-} ]]; then
        install -m644 "$MIGRATION_UKI" "$root/migration.efi"
    fi
    sha256sum "$media/$id.oci" | cut -d' ' -f1 >"$root/archive-digest"
fi
for tool in bash grep mount umount cp tar insmod mkdir ln mkfs.ext4 switch_root; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in dm_crypt loop erofs overlay fat vfat nls_iso8859_1; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
(cd "$root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) > "$scratch/initrd"
unset SECOND ISO SHARE BIOS SECURE_BOOT DISK_BUS
export LUFT_VM="$work" INITRD="$scratch/initrd" HEADLESS=1 NETWORK=0 TPM=0 MEMORY=4096 TIMEOUT=1200
export DISK_CACHE=none DISK="$scratch/helper.qcow2" DRIVES="$media/$id.oci:ro $work/install.qcow2"
export APPEND="console=ttyS0 panic=1 quiet luft.bootc-vm selinux=0 systemd.unit=multi-user.target systemd.mask=luft-swap.service systemd.mask=efi.mount systemd.mask=efi.automount systemd.journald.forward_to_console=1"
if [[ -n ${MIGRATION_UKI:-} || ${OFFLINE:-0} == 1 ]]; then APPEND+=" luft.stage-conversion"; fi
if [[ ${PLAINTEXT:-0} == 1 ]]; then
    [[ ${OFFLINE:-0} == 1 ]]
    APPEND+=" luft.plain"
fi
if [[ ${TRUSTED:-0} == 1 ]]; then APPEND+=" luft.prepare-trusted"; fi
base="$media/$id.base"
if [[ ! -e "$base" ]]; then
    (
        container=$(podman create --network none "$id")
        trap 'podman rm "$container" >/dev/null' EXIT
        podman export -o "$scratch/system.tar" "$container"
    )
    rm -f "$base.partial"
    truncate -s 22G "$base.partial"
    SERIAL="$work/unpack.log" DISK="$base.partial" DRIVES="$scratch/system.tar:ro" APPEND="$APPEND unpack" os/vm/qemu.sh -no-reboot
    grep -aF 'Bootc helper prepared' "$work/unpack.log"
    mv "$base.partial" "$base"
    rm "$scratch/system.tar"
fi
qemu-img create -q -f qcow2 -F raw -b "$base" "$DISK"
qemu-img create -q -f qcow2 "$work/install.qcow2" "$size"
export SERIAL="$work/install.log"
os/vm/qemu.sh -no-reboot
if [[ -n ${MIGRATION_UKI:-} || ${OFFLINE:-0} == 1 ]]; then
    grep -aF 'Prepared firmware disk' "$SERIAL" || { grep -a 'install\[' "$SERIAL" | tail -30; exit 1; }
    if [[ ${OFFLINE:-0} == 1 ]]; then
        cp "$FIRMWARE_VM"/{vars.qcow2,queued-keys} "$work/"
    fi
    exit 0
fi
grep -aF 'Bootable system prepared' "$SERIAL" || { grep -a 'install\[' "$SERIAL" | tail -30; exit 1; }
sed -nE 's/.*Queued keys: ([12]).*/\1/p' "$SERIAL" | tail -1 >"$work/queued-keys"
[[ -s "$work/queued-keys" ]]
