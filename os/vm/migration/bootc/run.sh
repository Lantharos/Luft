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
here=os/vm/migration/bootc
if [[ ! -f "$work/$id.tar" ]]; then
    container=$(podman create --network none "$id")
    trap 'podman rm "$container" >/dev/null' EXIT
    podman export -o "$work/$id.partial" "$container"
    mv "$work/$id.partial" "$work/$id.tar"
    podman rm "$container" >/dev/null
    trap - EXIT
fi
if [[ ! -f "$work/$id.oci" ]]; then
    podman save --quiet --format oci-archive --output "$work/$id.partial" "$id"
    mv "$work/$id.partial" "$work/$id.oci"
fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
root="$scratch/root"
mkdir -p "$root"/{bin,lib64,sys,proc,target,dev,run}
install -m755 "$here/init" "$root/init"
install -m755 "$here/install" os/vm/guest/queue-key.sh "$root/"
install -m644 "$here/luft-bootc-setup.service" os/vm/guest/serial-console.conf "$root/"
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
export DISK="$work/$id.helper" DRIVES="$work/$id.tar:ro $work/install.qcow2 $work/$id.oci:ro"
export APPEND="console=ttyS0 panic=1 quiet luft.bootc-vm selinux=0 systemd.unit=multi-user.target systemd.mask=luft-swap.service systemd.mask=efi.mount systemd.mask=efi.automount systemd.journald.forward_to_console=1"
if [[ ${TRUSTED:-0} == 1 ]]; then APPEND+=" luft.prepare-trusted"; fi
if [[ ! -e "$DISK" ]]; then
    truncate -s 22G "$DISK"
    APPEND+=" unpack"
fi
qemu-img create -q -f qcow2 "$work/install.qcow2" 48G
export SERIAL="$work/install.log"
os/vm/qemu.sh -no-reboot
grep -aF 'Bootable system prepared' "$SERIAL" || { grep -a 'install\[' "$SERIAL" | tail -30; exit 1; }
sed -nE 's/.*Queued keys: ([12]).*/\1/p' "$SERIAL" | tail -1 >"$work/queued-keys"
[[ -s "$work/queued-keys" ]]
