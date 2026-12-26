#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$here/../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_SIGN_IN_VM:-$luft/target/vm/sign-in}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
base="${LUFT_SYSTEM:-$image_name-system:45}"
tools="$image_name-sign-in-tools"
serial="$vm/serial.log"
card_pin=12345678

# shellcheck source=os/image/throwaway-keys.sh
source "$luft/os/image/throwaway-keys.sh"
use_signing_keys
require_signed_by_keys "$base"

setup="semodule -i /usr/share/selinux/packages/luft/*.cil && dnf install -y -q pcsc-lite pcsc-lite-ccid opensc python3-cryptography && dnf clean all \
  && chgrp luft-keyring /usr/libexec/luft-keyring && chmod 2755 /usr/libexec/luft-keyring \
  && systemctl enable sign-in-check.service luft-sign-in.socket pcscd.socket portguard.service \
  && mkdir -p /var/roothome"

podman build --quiet --tag "$tools" --build-arg "FEDORA=$FEDORA" "$here" >/dev/null
"$here/card.sh" "$tools" "$vm/card" "$card_pin"
"$here/attestation.sh" "$vm/attestation"
start_stage
if from_this_tree; then
  bun "$luft/os/image/parts/components/install.ts" "$stage/root" security security/crates/keyring
  "$luft/desktop/authenticate/install.sh" "$stage/root"
fi
for script in "$here"/guest/*.py; do
  place 755 "$script" "/usr/libexec/sign-in-check/$(basename "$script")"
done
place 644 "$vm/card/authentication.pem" /usr/share/sign-in-check/issuer.pem
place 644 "$luft/security/crates/sign-in/daemon/src/card/fixtures/other.pem" /usr/share/sign-in-check/other.pem
for file in "$vm"/attestation/*.{key,pem,json}; do
  place 644 "$file" "/usr/share/sign-in-check/attestation/$(basename "$file")"
done
for model in "$vm"/attestation/models/*.json; do
  place 644 "$model" "/usr/share/luft-sign-in/key-models/$(basename "$model")"
done
place 644 "$here/guest/sign-in-check.service" /usr/lib/systemd/system/sign-in-check.service
place 644 "$here/guest/sign-in-authenticator.service" /usr/lib/systemd/system/sign-in-authenticator.service
place 644 "$here/guest/49-sign-in-check.rules" /etc/polkit-1/rules.d/49-sign-in-check.rules
place 644 "$here/guest/sign-in-check-remote.pam" /etc/pam.d/sign-in-check-remote
place 440 "$here/guest/sudoers" /etc/sudoers.d/sign-in-check
stage_empty_login_screen
build_check_image "$base" "$image_name-sign-in-check" "$setup"
make_check_disk "$image_name-sign-in-check"

rm -f "$serial"
python3 "$here/plug.py" "$vm" "$serial" "$vm/card" &
plugging=$!
sockets="$XDG_RUNTIME_DIR/luft-vm"
mkdir -p "$sockets"
podman run --rm --init --network none --security-opt label=disable --device /dev/kvm \
  --volume "$luft/os/vm:$luft/os/vm:ro" --volume "$vm:$vm" --volume "$sockets:$sockets" --env XDG_RUNTIME_DIR \
  --env DISK="$vm/disk.qcow2" --env TPM=0 --env NETWORK=0 --env HEADLESS=1 --env MEMORY=4096 --env SERIAL="$serial" \
  --env TIMEOUT=1200 --env LUFT_VM="$vm" "$tools" "$luft/os/vm/qemu.sh" \
  -device "piix3-usb-uhci,id=check" \
  -device "usb-ccid,bus=check.0,port=2,id=reader" \
  -device "ccid-card-emulated,backend=certificates,db=sql:$vm/card,cert1=authentication,cert2=signing,cert3=encryption,id=card,bus=reader.0" || true
kill "$plugging" 2>/dev/null || true
expect_in_log "$serial" sign-in-check "DONE passed=[0-9]* failed=0"
