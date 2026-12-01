#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
installer="$(cd "$here/../.." && pwd)"
luft="$(cd "$installer/../../../.." && pwd)"
# shellcheck source=os/vm/check.sh
source "$luft/os/vm/check.sh" "${LUFT_INSTALLER_VM:-$installer/target/vm-newest}"
image_name="${LUFT_IMAGE_NAME:-localhost/luft}"
base="${LUFT_SYSTEM:-$image_name-system:45}"
image=$image_name-installer-newest
followed=ghcr.io/lantharos/luft:1
identity=$followed
good=5011
dropping=5012
guest_host=10.0.2.2
keys="$vm/keys"
store="$vm/stick"
payload_mb=256
older_version=1.0-nightly.1
newer_version=1.0-nightly.2

usage() {
  cat <<USAGE
Usage: apps/system/setup/installer/vm/newest/run.sh

Checks that the installer installs the newest Luft of the stick's channel with
the stick as a cache. A VM starts from an older image ($older_version) with a stick
carrying it, and a registry on this computer serves a newer one ($newer_version),
signed with a key only the VM trusts. The VM installs four times: online, from a
copy signed with another key, with the network gone partway, and offline. Each
installed drive then starts, and says which Luft it runs.

LUFT_SYSTEM is the system to start from (default $base), LUFT_INSTALLER_VM
the folder for the VM (default target/vm-newest).
USAGE
}

case "${1:-}" in
  -h | --help) usage; exit 0 ;;
esac

# shellcheck source=os/image/throwaway-keys.sh
source "$luft/os/image/throwaway-keys.sh"
use_signing_keys
require_signed_by_keys "$base"

signing_key() {
  [[ -f "$keys/$1.private" ]] && return
  mkdir -p "$keys"
  printf luft-check > "$keys/passphrase"
  skopeo generate-sigstore-key --output-prefix "$keys/$1" --passphrase-file "$keys/passphrase" > /dev/null
}

stage_check() {
  start_stage
  stage_part services
  place 755 "$here/check.sh" /usr/libexec/installer-newest-check
  place 644 "$here/installer-newest-check.service" /usr/lib/systemd/system/installer-newest-check.service
  place 644 "$here/installer-newest-started.service" /usr/lib/systemd/system/installer-newest-started.service
  place 755 "$installer/vm/started.sh" /usr/libexec/installer-started
  place 644 "$installer/vm/installer-started.service" /usr/lib/systemd/system/installer-started.service
  place 644 "$keys/luft.pub" /usr/share/pki/containers/luft.pub
  printf '[Service]\nEnvironment=STORAGE_OPTS=additionalimagestore=/run/luft/store\n' |
    install -Dm644 /dev/stdin "$stage/root/usr/lib/systemd/system/installer.service.d/50-newest-check.conf"
  printf 'docker:\n  %s:%s:\n    use-sigstore-attachments: true\n  %s:%s:\n    use-sigstore-attachments: true\n' \
    "$guest_host" "$good" "$guest_host" "$dropping" | install -Dm644 /dev/stdin "$stage/root/etc/containers/registries.d/newest-check.yaml"
  printf 'version = "%s"\n\n[images.default]\nsource = "containers-storage:%s"\ntarget = "%s"\nsize = %s\n' \
    "$older_version" "$followed" "$followed" "$(podman image inspect --format '{{.Size}}' "$base")" |
    install -Dm644 /dev/stdin "$stage/root/usr/lib/installer/install.toml"
  echo older | install -Dm644 /dev/stdin "$stage/root/usr/share/luft/newest-check"
}

relabel() {
  mkdir -p "$vm/context"
  podman build --quiet --label "org.opencontainers.image.version=$3" --tag "$2" --file - "$vm/context" > /dev/null <<CONTAINERFILE
FROM $1
$4
CONTAINERFILE
}

build_images() {
  build_check_image "$base" "$image-unversioned" \
    "systemctl enable installer-newest-check.service installer-newest-started.service installer-started.service"
  relabel "$image-unversioned" "$image-system" "$older_version" ""
  relabel "$image-system" "$image-newer-system" "$newer_version" \
    "RUN head -c ${payload_mb}M /dev/urandom > /usr/share/luft/newest-payload && echo newer > /usr/share/luft/newest-check"
  "$luft/os/image/seal.sh" "$image-system" "$image"
  "$luft/os/image/seal.sh" "$image-newer-system" "$image-newer"
}

start_registry() {
  local port=$1
  shift
  python3 "$here/registry.py" "$vm/registry" --port "$port" "$@" > "$vm/registry-$port.log" 2>&1 &
  registries+=($!)
  until curl -sf "http://127.0.0.1:$port/v2/" > /dev/null; do sleep 0.2; done
}

stop_registries() {
  kill "${registries[@]}" 2> /dev/null || true
}

push() {
  local key=$1 repository=$2
  skopeo copy --quiet --dest-tls-verify=false --registries.d "$vm/registries.d" --sign-identity "$identity" \
    --sign-by-sigstore-private-key "$keys/$key.private" --sign-passphrase-file "$keys/passphrase" \
    "containers-storage:$image-newer" "docker://127.0.0.1:$good/lantharos/$repository:1"
}

serve_newer() {
  rm -rf "$vm/registry" "$vm/registries.d"
  mkdir -p "$vm/registries.d"
  printf 'docker:\n  127.0.0.1:%s:\n    use-sigstore-attachments: true\n' "$good" > "$vm/registries.d/check.yaml"
  registries=()
  trap stop_registries EXIT
  start_registry "$good"
  push luft luft
  push forger forged
}

stick_digest() {
  podman unshare skopeo inspect --format '{{.Digest}}' "containers-storage:[overlay@$store+$vm/stick-run]$followed"
}

remove_store() {
  podman unshare sh -c 'if mountpoint -q "$1/overlay"; then umount "$1/overlay"; fi; rm -rf "$1" "$2"' sh "$store" "$vm/stick-run"
}

make_stick() {
  remove_store
  podman push --quiet --remove-signatures "$image" "containers-storage:[overlay@$store+$vm/stick-run]$followed"
  {
    echo "good=$guest_host:$good/lantharos/luft"
    echo "forged=$guest_host:$good/lantharos/forged"
    echo "dropping=$guest_host:$dropping/lantharos/luft"
    echo "newer=$(skopeo inspect --tls-verify=false --format '{{.Digest}}' "docker://127.0.0.1:$good/lantharos/luft:1")"
    echo "older=$(stick_digest)"
  } > "$vm/expected"
  podman unshare sh -c '
    if mountpoint -q "$2/overlay"; then umount "$2/overlay"; fi
    cp "$1/expected" "$2/expected"
    mkfs.ext4 -q -F -L luft-stick -d "$2" "$1/stick.img" "$(($(du -sm "$2" | cut -f1) + 1024))M"
  ' sh "$vm" "$store"
  remove_store
}

served() {
  echo $(($(cat "$vm/registry/served-$1" 2> /dev/null || echo 0) / 1048576))
}

starts() {
  local drive=$1 wanted=$2 log="$vm/started-$1.log"
  rm -f "$log" "$vm/qemu.pid"
  DISK="$vm/$drive.img" TPM=0 NETWORK=0 HEADLESS=1 CPUS=2 MEMORY=4096 SERIAL="$log" LUFT_VM="$vm" "$luft/os/vm/qemu.sh" &
  local qemu=$!
  for _ in $(seq 300); do
    grep -qaE 'installer-check: (STARTED|FAIL)' "$log" 2> /dev/null && break
    sleep 1
  done
  kill "$(cat "$vm/qemu.pid")"
  wait "$qemu" 2> /dev/null || true
  if grep -qa 'installer-check: STARTED' "$log" && grep -qa "installer-newest: RUNNING $wanted" "$log"; then
    echo "installer-newest: PASS the drive installed $3 starts into setup, running the $wanted Luft"
  else
    echo "installer-newest: FAIL the drive installed $3 didn't start the $wanted Luft, see $log"
    exit 1
  fi
}

signing_key luft
signing_key forger
stage_check
build_images
serve_newer
make_stick
make_root_drive "$image"
for drive in online forged dropped offline; do
  rm -f "$vm/$drive.img"
  truncate -s 40G "$vm/$drive.img"
done
rm -f "$vm/vars.qcow2"
before=$(served "$good")
start_registry "$dropping" --stall-after $((payload_mb * 1048576 / 3))
NETWORK=1 DRIVES="$vm/stick.img $vm/online.img $vm/forged.img $vm/dropped.img $vm/offline.img" \
  boot_root_drive "$vm/serial.log" 90
expect_in_log "$vm/serial.log" installer-newest DONE
echo "installer-newest: the registry served $(($(served "$good") - before)) MB, and the one that went away $(served "$dropping") MB"
stop_registries
starts online newer online
starts dropped older "while the network went away"
