#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: kestrel/tools/session/desktop.sh nested|capture|performance|frames|motion|setup|scaling|kiosk" >&2
  echo "Starts one Kestrel session. kestrel/tools/session.sh is the way to run it." >&2
  exit 2
}

[[ $# -eq 1 ]] || usage
mode="$1"
# shellcheck source-path=SCRIPTDIR
source "$(dirname "$0")/environment.sh"
size="${KESTREL_CAPTURE_SIZE:-1440x900}"
case "$mode" in
  nested) args=(--wayland --devkit) ;;
  capture) args=(--headless --virtual-monitor "$size" --automation-script "$built_tools/automation/capture.js") ;;
  performance | frames | motion) args=(--headless --virtual-monitor "$size" --automation-script "$built_tools/automation/$mode.js") ;;
  setup) args=(--setup --headless --virtual-monitor "$size" --automation-script "$built_tools/automation/setup.js") ;;
  kiosk) args=(--headless --virtual-monitor "$size" --automation-script "$built_tools/automation/kiosk.js") ;;
  scaling)
    args=(--headless --automation-script "$built_tools/automation/scaling.js")
    while IFS=$'\t' read -r panel _; do args+=(--virtual-monitor "$panel"); done < "$tools/fixtures/scaling/panels.tsv"
    ;;
  *) usage ;;
esac
if [[ "$mode" =~ ^(capture|performance|frames|motion)$ && -n "${KESTREL_CAPTURE_SECONDARY_SIZE:-}" ]]; then
  args+=(--virtual-monitor "$KESTREL_CAPTURE_SECONDARY_SIZE")
fi

prepare_session "$session_dir" "$mode"
home="$session/state/luft-home"
mkdir -p "$home"
export KESTREL_HOST_SABINE="$HOME/.local/share/sabine"
export RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"
export HOME="$home"

runtime="${XDG_RUNTIME_DIR:-/tmp}/kestrel-$(session_hash "$session" 12)"
drives="${TMPDIR:-/tmp}/kestrel-drives-$(session_hash "$session" 12)"
if [[ "$mode" == nested ]]; then
  export PIPEWIRE_RUNTIME_DIR="$XDG_RUNTIME_DIR" PULSE_RUNTIME_PATH="$XDG_RUNTIME_DIR/pulse"
else
  export PIPEWIRE_RUNTIME_DIR="$runtime-pipewire" PULSE_RUNTIME_PATH="$runtime-pulse"
fi
export CUPS_SERVER="$runtime-cups.sock" KESTREL_AUTHENTICATE_SOCK="$runtime-authenticate.sock" KESTREL_READY_SOCK="$runtime-ready.sock"
export PULSE_SERVER="unix:$PULSE_RUNTIME_PATH/native"
[[ "$mode" == nested ]] || use_fixture_desktop "$drives"
[[ "$mode" != kiosk ]] || use_fixture_kiosk

scope="kestrel-session-$(session_hash "$session" 12)"
export KESTREL_SESSION_SCOPE="$scope.scope"
trap 'systemctl --user stop "$scope.scope" 2> /dev/null || true; fusermount3 -uz "$KESTREL_APP_RUNTIME_DIR/doc" 2> /dev/null || true; rm -rf --one-file-system "$cache_link" "$KESTREL_APP_RUNTIME_DIR" "$drives" "$runtime"-*' EXIT
trap 'exit 143' TERM INT

systemd-run --user --scope --quiet --collect --expand-environment=no --unit="$scope" \
  dbus-run-session -- "$tools/session/services.sh" "$mode" "$session" "${args[@]}" &
wait $!
