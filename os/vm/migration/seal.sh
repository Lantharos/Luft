#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
source os/image/throwaway-keys.sh
throwaway_keys
base=${LUFT_VM_SYSTEM_IMAGE:-localhost/luft-system:$FEDORA}
require_signed_by_keys "$base"
test_system="localhost/luft-login-vm-system:$FEDORA"
test_image="localhost/luft-login-vm:$FEDORA"
context=$(mktemp -d)
trap 'rm -rf "$context"' EXIT
units="$context/files/usr/lib/systemd/system"
install -Dm644 os/vm/guest/serial-console.conf "$units/serial-getty@ttyS0.service.d/luft-vm.conf"
mkdir -p "$units/getty.target.wants"
ln -s /usr/lib/systemd/system/serial-getty@.service "$units/getty.target.wants/serial-getty@ttyS0.service"
podman build --pull=never --network=none --build-arg "BASE=$base" -t "$test_system" -f - "$context" <<'EOF'
ARG BASE
FROM ${BASE}
COPY files/ /
EOF
os/image/seal.sh "$test_system" "$test_image"
