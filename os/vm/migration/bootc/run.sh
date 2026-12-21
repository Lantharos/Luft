#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${KERNEL:?Set KERNEL to the VM kernel matching installed modules}"
: "${LUFT_VM_CHECK_IMAGE:?Set LUFT_VM_CHECK_IMAGE to a locally sealed test image}"
work=${LUFT_VM:-"$HOME/.cache/luft-agents/scratch/sign-in-bootc/vm"}
mkdir -p "$work"
work=$(realpath "$work")
[[ ! -e "$work/install.qcow2" ]] || { echo "Use an empty LUFT_VM for a new installation" >&2; exit 1; }
id=$(podman image inspect --format '{{.Id}}' "$LUFT_VM_CHECK_IMAGE")
podman run --rm --network=none "$id" bash -ec '
    test -n "$(find /boot/EFI/Linux -name "*.efi" -print -quit)"
    cd /usr/lib/systemd/system
    test -L getty.target.wants/serial-getty@ttyS0.service
    grep -qx ExecCondition= serial-getty@ttyS0.service.d/luft-vm.conf
' || { echo "Build a sealed test image with os/vm/migration/seal.sh" >&2; exit 1; }
here=os/vm/migration/bootc
media=${LUFT_BOOTC_MEDIA:-$work}
mkdir -p "$media"
media=$(realpath "$media")
exec 9>"$media/media.lock"
flock -n 9
if [[ ! -f "$media/$id.tar" ]]; then
    container=$(podman create --network none "$id")
    trap 'podman rm "$container" >/dev/null' EXIT
    podman export -o "$media/$id.partial" "$container"
    mv "$media/$id.partial" "$media/$id.tar"
    podman rm "$container" >/dev/null
    trap - EXIT
fi
if [[ ! -f "$media/$id.oci" ]]; then
    podman save --quiet --format oci-archive --output "$media/$id.partial" "$id"
    mv "$media/$id.partial" "$media/$id.oci"
fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
root="$scratch/root"
mkdir -p "$root"/{bin,lib64,sys,proc,target,dev,run}
install -m755 "$here/init" "$root/init"
install -m755 "$here/install" os/vm/guest/queue-key.sh "$root/"
install -m644 "$here/luft-bootc-setup.service" "$root/"
size=48G
if [[ -n ${MIGRATION_UKI:-} ]]; then
    size=18G
    install -m755 target/release/{luft-migration,luft-stage} os/migration/stage.sh "$here/conversion" "$root/"
    install -m644 "$MIGRATION_UKI" "$root/migration.efi"
    sha256sum "$media/$id.oci" | cut -d' ' -f1 >"$root/archive-digest"
fi
for tool in bash grep mount cp tar insmod mkdir ln mkfs.ext4 switch_root; do
    cp -L "$(command -v "$tool")" "$root/bin/$tool"
done
ldd "$root"/bin/* | awk '/=> \// {print $3} NF > 1 && $1 ~ /^\// {print $1}' | sort -u |
    while read -r library; do cp -L "$library" "$root/lib64/"; done
for module in dm_crypt loop erofs overlay fat vfat nls_iso8859_1; do
    xz -dc "$(modinfo -n "$module")" > "$root/$module.ko"
done
(cd "$root" && find . -print0 | cpio --owner=0:0 --quiet -o -0 -H newc) > "$scratch/initrd"
unset SECOND ISO SHARE BIOS SECURE_BOOT DISK_BUS
export LUFT_VM="$work" INITRD="$scratch/initrd" HEADLESS=1 NETWORK=0 TPM=0 MEMORY=6144 TIMEOUT=1200
export DISK="$media/$id.helper" DRIVES="$media/$id.tar:ro $work/install.qcow2 $media/$id.oci:ro"
export APPEND="console=ttyS0 panic=1 quiet luft.bootc-vm selinux=0 systemd.unit=multi-user.target systemd.mask=luft-swap.service systemd.mask=efi.mount systemd.mask=efi.automount systemd.journald.forward_to_console=1"
if [[ -n ${MIGRATION_UKI:-} ]]; then APPEND+=" luft.stage-conversion"; fi
if [[ ${TRUSTED:-0} == 1 ]]; then APPEND+=" luft.prepare-trusted"; fi
if [[ ! -e "$DISK" ]]; then
    truncate -s 22G "$DISK"
    APPEND+=" unpack"
fi
qemu-img create -q -f qcow2 "$work/install.qcow2" "$size"
export SERIAL="$work/install.log"
os/vm/qemu.sh -no-reboot
if [[ -n ${MIGRATION_UKI:-} ]]; then
    grep -aF 'Prepared firmware disk' "$SERIAL" || { grep -a 'install\[' "$SERIAL" | tail -30; exit 1; }
    exit 0
fi
grep -aF 'Bootable system prepared' "$SERIAL" || { grep -a 'install\[' "$SERIAL" | tail -30; exit 1; }
sed -nE 's/.*Queued keys: ([12]).*/\1/p' "$SERIAL" | tail -1 >"$work/queued-keys"
[[ -s "$work/queued-keys" ]]
