#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 0 ]]; then
  echo "Usage: kestrel/tools/session/greeter.sh" >&2
  echo "Runs the login screen checks headless. kestrel/tools/session.sh greeter is the way to run it." >&2
  exit 2
fi
# shellcheck source-path=SCRIPTDIR
source "$(dirname "$0")/environment.sh"
fixtures="$built_tools/fixtures/greeter"
prepare_session "$session_dir" greeter
run="$session/greeter"
events="$run/events.jsonl"
socket_dir="$(mktemp -d -p "${XDG_RUNTIME_DIR:-/tmp}" kestrel-greetd.XXXXXX)"
socket="$socket_dir/greetd.sock"
pids=()

cleanup() {
  kill "${pids[@]}" 2> /dev/null || true
  wait "${pids[@]}" 2> /dev/null || true
  rm -rf "$socket_dir"
  rm -f "$cache_link"
}
trap cleanup EXIT

start() {
  "$@" &
  pids+=($!)
}

rm -rf "$run"
mkdir -p "$run"/{images,state/users/2001,state/users/2002,state/users/2003,data/wayland-sessions,config,cache,state-home}
: > "$events"
gjs -m "$fixtures/images.js" "$run/images"
cp "${KESTREL_CAPTURE_WALLPAPER:-$run/images/mara-wallpaper.png}" "$run/state/users/2001/wallpaper.jpg"
cp "${KESTREL_CAPTURE_WALLPAPER:-$run/images/mara-dark-wallpaper.png}" "$run/state/users/2001/wallpaper-dark.jpg"
cp "$run/images/theo-wallpaper.png" "$run/state/users/2002/wallpaper.jpg"
cp "$run/images/ines-wallpaper.png" "$run/state/users/2003/wallpaper.jpg"
hour=$((10#$(date +%H)))
printf '{"style":"light","schedule":"custom","window":[%d,%d],"coordinates":null,"roundedCorners":true,"lock":{"clock":"monument","clockColor":"","date":"above","material":"frosted","clockPlace":"bottom-start","signInPlace":"middle-center"}}' $(((hour + 23) % 24)) $(((hour + 12) % 24)) > "$run/state/users/2001/style.json"
printf '{"style":"light","schedule":"off","window":[0,0],"coordinates":null,"roundedCorners":false,"lock":{"clock":"stacked","clockColor":"#f3e9d2","date":"below","material":"fluted","clockPlace":"top-start","signInPlace":"middle-center"}}' > "$run/state/users/2003/style.json"
printf '[Desktop Entry]\nName=Kestrel\nExec=kestrel-session\nDesktopNames=Kestrel;GNOME\n' > "$run/data/wayland-sessions/kestrel.desktop"
printf '[Desktop Entry]\nName=Sway\nExec=sway\n' > "$run/data/wayland-sessions/sway.desktop"
export XDG_DATA_DIRS="$run/data:$XDG_DATA_DIRS"

start dbus-daemon --session --nofork --print-address=3 3> "$run/system-bus"
wait_until "the stand-in system bus" test -s "$run/system-bus"
DBUS_SYSTEM_BUS_ADDRESS="$(head -n1 "$run/system-bus")"
export DBUS_SYSTEM_BUS_ADDRESS

start gjs -m "$fixtures/systemServices.js" "$run/images" "$events"
start "$root/target/release/kestrel-greeter-service" --unprivileged --state-dir "$run/state"
start gjs -m "$fixtures/greetd.js" "$socket" "$events"
wait_until "the accounts service" gdbus introspect --system --dest org.freedesktop.Accounts --object-path /org/freedesktop/Accounts
wait_until "the greeter service" gdbus introspect --system --dest com.lantharos.Greeter1 --object-path /com/lantharos/Greeter1
wait_until "the greetd socket" test -S "$socket"

gjs -m "$fixtures/loginSettings.js" "$run/images" "$run/state"

export GREETD_SOCK="$socket"
export KESTREL_GREETER_STATE_DIR="$run/state" KESTREL_GREETER_EVENTS="$events" KESTREL_GREETER_IMAGES="$run/images"
export GSETTINGS_BACKEND=memory
export PIPEWIRE_RUNTIME_DIR="$socket_dir" PULSE_SERVER="unix:$socket_dir/pulse"
ln -sfn "$run/cache" "$cache_link"
export XDG_CONFIG_HOME="$run/config" XDG_STATE_HOME="$run/state-home"
mkdir -p "$KESTREL_CAPTURE_DIR"

dbus-run-session -- meson devenv -C "$build" "$build/src/kestrel" --greeter \
  --headless --virtual-monitor "${KESTREL_CAPTURE_SIZE:-1440x900}" --automation-script "$built_tools/automation/greeter.js"
gjs -m "$fixtures/signedIn.js" "$events"
