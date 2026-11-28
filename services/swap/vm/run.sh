#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$here/../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_SWAP_VM:-$luft/target/vm/swap}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
base="${LUFT_SYSTEM:-$image_name-system:45}"
check_image="$image_name-swap-check"
serial="$vm/serial.log"
fixtures=/usr/libexec/luft-memory-check

# shellcheck source=os/image/throwaway-keys.sh
source "$luft/os/image/throwaway-keys.sh"
use_signing_keys
require_signed_by_keys "$base"

start_stage
place 755 "$here/hog.py" "$fixtures/hog.py"
place 644 "$luft/kestrel/tools/fixtures/clients/wayland/client.py" "$fixtures/client.py"
place 755 "$here/compressed.sh" /usr/libexec/luft-swap-compressed-check
for where in plain live; do
  place 644 "$here/luft-swap-$where-check.service" "/usr/lib/systemd/system/luft-swap-$where-check.service"
done
build_check_image "$base" "$check_image" "systemctl enable luft-swap-plain-check.service luft-swap-live-check.service"
"$luft/os/image/seal.sh" "$check_image" "$check_image:45"
podman tag "$check_image:45" "$check_image:45-nvidia"

make_root_drive "$check_image:45"
relabel_root_drive "$serial"
SELINUX="selinux=1 enforcing=1" APPEND="luft.swap-check=plain" boot_root_drive "$serial" 5
expect_in_log "$serial" luft-swap-check "PASS"

LUFT_ISO="$vm/iso" "$luft/os/iso/build.sh" "$check_image:45"
rm -f "$serial"
ISO="$(echo "$vm"/iso/luft-*.iso)" TPM=0 NETWORK=0 HEADLESS=1 MEMORY=4096 SERIAL="$serial" \
  TIMEOUT=600 LUFT_VM="$vm" "$luft/os/vm/qemu.sh" || true
expect_in_log "$serial" luft-swap-check "PASS"

VM_ENCRYPTED=1 LUFT_VM="$vm" "$luft/os/vm/disk.sh" "$check_image:45"
MEMORY=6144 python3 "$luft/os/vm/check.py" --vm "$vm" --minutes 75 memory
