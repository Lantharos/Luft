#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$here/../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_APPS_VM:-$luft/target/vm/apps}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
serial="$vm/serial.log"

setup="useradd -m pat && useradd -m -G wheel ada \
  && install -D -m 755 /usr/bin/true /usr/lib/game/run \
  && install -D -m 755 /usr/bin/true /usr/bin/game-tool \
  && install -D -m 755 /usr/bin/true /usr/lib/sabine/org.example.Sabine/run \
  && install -D -m 755 /usr/bin/true /usr/share/appguard-check/flatpak-run \
  && printf '#!/home/pat/bin/interpreter\\n' > /usr/share/appguard-check/own-interpreter \
  && chmod 755 /usr/share/appguard-check/own-interpreter \
  && systemctl enable appguard.service locksmith.service locksmith.path appguard-check.service"

start_stage
if from_this_tree; then
  bun "$luft/os/image/parts/components/install.ts" "$stage/root" security services/locksmith services/cli
fi
place 755 "$here/check.sh" /usr/libexec/appguard-check
place 644 "$here/appguard-check.service" /usr/lib/systemd/system/appguard-check.service
place 644 "$here/org.example.Game.desktop" /usr/share/applications/org.example.Game.desktop
place 644 "$here/org.example.Tool.desktop" /usr/share/applications/org.example.Tool.desktop
build_check_image "$(base_image)" "$image_name-apps-check" "$setup"
make_root_drive "$image_name-apps-check"
relabel_root_drive "$serial.relabel"

CPUS=2 MEMORY=3072 SELINUX="selinux=1 enforcing=1" boot_root_drive "$serial" 10
expect_in_log "$serial" appguard-check "PASS everything"
