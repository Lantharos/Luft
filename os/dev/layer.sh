#!/usr/bin/env bash
set -euo pipefail

dev="$(cd "$(dirname "$0")" && pwd)"

# shellcheck source=os/image/build.sh
source "$dev/../image/build.sh"
# shellcheck source=os/image/files/usr/libexec/luft-dev-layer
source "$dev/../image/files/usr/libexec/luft-dev-layer"

layer_usage() {
  cat <<'USAGE'
Usage: os/dev/layer.sh apply [PART...]
       os/dev/layer.sh status
       os/dev/layer.sh reset

Runs this working tree's build of Luft's own parts on an installed Luft, without
touching its signed image. apply builds the parts the way the image build does
(default: desktop) and lays them over /usr as a system extension. It stays
across restarts until reset, and is taken off by itself when Luft updates.

  desktop       Desktop session, settings, search, greeter, keyring and watchdog
  desktop-stack Kestrel compositor and Roof shell
  boot        trustd, USB protection and Sushi, as far as they run after startup
  services    The installer, updater, system packages, sleep, accounts, speech and Windows services
  native      Settings, Rover, Schelf, Terminal, Barometer, Disks, Draft, Keyboards, Magpie and Install Luft
  app-NAME    A store app built with Sabine, called NAME in apps/store
USAGE
}

check_parts() {
  local name
  for name; do
    case "$name" in
      desktop | desktop-stack | boot | services | native) ;;
      app-meet) echo "Meet Luft runs on Windows, not on Luft." >&2; exit 2 ;;
      app-*) app_folder "${name#app-}" >/dev/null || { echo "There is no app called ${name#app-}." >&2; exit 2; } ;;
      *) layer_usage >&2; exit 2 ;;
    esac
  done
}

require_luft() {
  [[ "$(. /usr/lib/os-release && echo "$ID")" == luft && -f /usr/share/luft/base-image ]] && return
  echo "Development layers go over an installed Luft whose image records what it was built on." >&2
  exit 1
}

build_layer_parts() {
  local name ref
  base="$(</usr/share/luft/base-image)"
  podman_options=()
  snapshot_tree
  resolve_rebuilds "$@"
  while read -r -u 3 name ref; do
    part_exists "$ref" || build_part "$name" "$ref"
    extract_part "$name" "$ref"
  done 3< <(part_refs "$@")
}

missing_libraries() {
  local provided
  provided="$(part_files provided.txt "$@")"
  part_files needed.txt "$@" | sort -u |
    grep -vxF -f <(printf '%s\n' "$provided"; /usr/sbin/ldconfig -p | awk 'NR > 1 {print $1}') || true
}

check_running_system() {
  local missing
  missing="$(missing_libraries "$@")"
  [[ -z "$missing" ]] && return
  echo "This build needs what the installed Luft doesn't have, so it needs a new image:" >&2
  echo "$missing" >&2
  exit 1
}

commit() {
  local described
  described="$(git -C "$luft" rev-parse --short HEAD)"
  [[ -z "$(git -C "$luft" status --porcelain)" ]] || described+=" with changes"
  echo "$described"
}

apply() {
  local parts=("${@:-desktop}") name stages=()
  check_parts "${parts[@]}"
  [[ " ${parts[*]} " != *" services "* ]] || parts+=(rclone)
  require_luft
  build_layer_parts "${parts[@]}"
  check_running_system "${parts[@]}"
  for name in "${parts[@]}"; do stages+=("$state/parts/$name/stage"); done
  sudo "$dev/merge.sh" apply "$(commit)" "${parts[*]}" "${stages[@]}"
}

status() {
  if [[ -f "$dropped" ]]; then
    echo "The build of $(field LUFT_DEV_COMMIT "$dropped") was taken off when Luft updated."
  fi
  if [[ ! -f "$layer_state/release" ]]; then
    echo "Luft runs its signed image as it is."
    return
  fi
  echo "Laid over /usr: $(field LUFT_DEV_PARTS "$layer_state/release")"
  echo "From: $(field LUFT_DEV_COMMIT "$layer_state/release"), built $(field LUFT_DEV_BUILT "$layer_state/release")"
  if [[ -f /usr/lib/extension-release.d/extension-release.luft-working-tree ]]; then
    echo "Merged: yes"
  else
    echo "Merged: no, run os/dev/layer.sh apply again"
  fi
}

case "${1:-}" in
  apply) apply "${@:2}" ;;
  status) status ;;
  reset) sudo "$dev/merge.sh" reset ;;
  -h | --help) layer_usage ;;
  *) layer_usage >&2; exit 2 ;;
esac
