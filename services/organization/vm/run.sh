#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$here/../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_ORGANIZATION_VM:-$luft/target/vm/organization}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
serial="$vm/serial.log"
target="${CARGO_TARGET_DIR:-$luft/target}"
address=https://localhost:8443/.well-known/luft/acme
files="$vm/files"

(cd "$luft" && cargo build -q -p luft-cli && cargo build -q -p luft-joining --example sticks)
luft_org() { "$target/debug/luft" org "$@" > /dev/null; }

rm -rf "$files" "$vm/acme" "$vm/other" "$vm/rotated" "$vm/retired"
mkdir -p "$files/stick"
luft_org new Acme --address "$address" --folder "$vm/acme"
luft_org new Other --address "$address" --folder "$vm/other"
printf '[organization]\nname = "Acme"\n\n[screen-lock]\nlock-after = 60\n\n[[network.wifi]]\nname = "Acme"\npassword = "secret"\n' > "$vm/acme/policy.toml"
luft_org sign --folder "$vm/acme"
cp "$vm/acme/enrollment.toml" "$files/first.toml"
cp "$vm/acme/enrollment.toml" "$files/stick/luft-enrollment.toml"
sed -i 's/lock-after = 60/lock-after = 120/' "$vm/acme/policy.toml"
luft_org sign --folder "$vm/acme"
cp "$vm/acme/enrollment.toml" "$files/newer.toml"
sed 's/lock-after = 120/lock-after = 5/' "$files/newer.toml" > "$files/tampered.toml"
cp "$vm/acme/policy.toml" "$files/unsigned.toml"
luft_org sign --folder "$vm/other"
cp "$vm/other/enrollment.toml" "$files/other.toml"
luft_org sign --release all --folder "$vm/acme"
luft_org sign --release 0000-0000-0000-0000 --folder "$vm/acme"
cp "$vm/acme/releases/all.toml" "$files/release-all.toml"
cp "$vm/acme/releases/0000-0000-0000-0000.toml" "$files/release-other.toml"
rm -rf "$vm/acme/releases"
cp -a "$vm/acme" "$vm/rotated"
sed -i 's/lock-after = 120/lock-after = 180/' "$vm/rotated/policy.toml"
luft_org rotate --folder "$vm/rotated"
cp "$vm/rotated/enrollment.toml" "$files/rotation.toml"
cp -a "$vm/rotated" "$vm/retired"
mv "$vm/retired/previous.key" "$vm/retired/signing.key"
sed -i 's/lock-after = 180/lock-after = 240/' "$vm/retired/policy.toml"
luft_org sign --folder "$vm/retired"
cp "$vm/retired/enrollment.toml" "$files/old-key.toml"
rm "$vm/rotated/previous.key"
sed -i 's/lock-after = 180/lock-after = 300/' "$vm/rotated/policy.toml"
luft_org sign --folder "$vm/rotated"
cp "$vm/rotated/enrollment.toml" "$files/new-key.toml"
luft_org rotate --folder "$vm/other"
cp "$vm/other/enrollment.toml" "$files/foreign-rotation.toml"
mkfs.ext4 -q -F -L ACME -d "$files/stick" "$vm/stick.img" 16M

setup="useradd -m -G wheel checker && useradd -m mara \
  && systemctl enable locksmith.service locksmith.path organization-check.service"

start_stage
if from_this_tree; then
  bun "$luft/os/image/parts/components/install.ts" "$stage/root" services/organization services/cli services/locksmith
fi
place 755 "$here/check.sh" /usr/libexec/organization-check
place 755 "$here/serve.py" /usr/libexec/organization-check-serve
place 755 "$target/debug/examples/sticks" /usr/libexec/organization-check-sticks
place 644 "$here/organization-check.service" /usr/lib/systemd/system/organization-check.service
place 644 "$here/check.rules" /etc/polkit-1/rules.d/90-organization-check.rules
for file in "$files"/*.toml; do
  place 644 "$file" "/usr/share/organization-check/${file##*/}"
done
mkdir -p "$stage/root/usr/share/organization-check/acme"
cp -a "$vm/acme/." "$stage/root/usr/share/organization-check/acme/"
build_check_image "$(base_image)" "$image_name-organization-check" "$setup"
make_root_drive "$image_name-organization-check"
relabel_root_drive "$serial.relabel"

CPUS=2 MEMORY=3072 NETWORK=1 SELINUX="selinux=1 enforcing=1" boot_root_drive "$serial" 10 \
  -device qemu-xhci,id=check -drive "if=none,id=stick,format=raw,file=$vm/stick.img" -device usb-storage,bus=check.0,drive=stick,serial=STICK
podman rmi -f "$image_name-organization-check" > /dev/null
expect_in_log "$serial" organization-check "PASS everything"
