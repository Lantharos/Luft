#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$here/../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_KIOSK_VM:-$luft/target/vm/kiosk}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
serial="$vm/serial.log"

app() { echo "install -D -m 755 /usr/bin/true $1"; }
setup="useradd -m desk && useradd -m -G wheel ada \
  && $(app /usr/lib/sabine/org.example.Signage/run) && $(app /usr/lib/sabine/org.example.Pos/run) && $(app /usr/lib/sabine/org.example.Other/run) \
  && dnf install -y -q python3-cryptography && dnf clean all \
  && systemctl enable appguard.service locksmith.service locksmith.path luft-kiosk.service kiosk-check.service"

start_stage
if from_this_tree; then
  bun "$luft/os/image/parts/components/install.ts" "$stage/root" security services/locksmith services/kiosk security/crates/greeter
  setup="semodule -i /usr/share/selinux/packages/luft/luft-greeter.cil /usr/share/selinux/packages/luft/luft-sign-in.cil && $setup"
fi
place 755 "$here/check.sh" /usr/libexec/kiosk-check
place 755 "$luft/security/vm/sign-in/guest/authenticator.py" /usr/libexec/kiosk-check-key
place 644 "$here/kiosk-check.service" /usr/lib/systemd/system/kiosk-check.service
place 644 "$here/organization.toml" /etc/luft/policy.d/10-kiosk-check.toml
place 644 "$here/greetd.conf" /etc/systemd/system/greetd.service.d/zz-kiosk-check.conf
for app in org.example.Signage org.example.Pos org.example.Other; do
  printf '[Desktop Entry]\nType=Application\nName=%s\nExec=/usr/lib/sabine/%s/run\n' "$app" "$app" > "$vm/$app.desktop"
  place 644 "$vm/$app.desktop" "/usr/share/applications/$app.desktop"
done
build_check_image "$(base_image)" "$image_name-kiosk-check" "$setup"
make_root_drive "$image_name-kiosk-check"
relabel_root_drive "$serial.relabel"

CPUS=2 MEMORY=3072 SELINUX="selinux=1 enforcing=1" boot_root_drive "$serial" 10
expect_in_log "$serial" kiosk-check "PASS everything"
