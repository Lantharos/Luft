#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: kestrel/tools/session/services.sh MODE SESSION_DIR KESTREL_ARGS..." >&2
  echo "Starts the stand-in services of one session on its private bus, then Kestrel." >&2
  exit 2
fi
mode="$1"
session="$2"
shift 2
# shellcheck source-path=SCRIPTDIR
source "$(dirname "$0")/environment.sh"
fixtures="$tools/fixtures"
built_fixtures="$built_tools/fixtures"
pids=()

stop_services() {
  kill "${pids[@]}" 2> /dev/null || true
  wait "${pids[@]}" 2> /dev/null || true
}
trap stop_services EXIT

restore_settings() {
  if [[ "$mode" == nested ]]; then
    for section in background interface input-sources; do
      dconf reset -f "/org/gnome/desktop/$section/"
      dconf load "/org/gnome/desktop/$section/" < "$session/$section.ini"
    done
    dconf write /org/gnome/desktop/session/idle-delay 'uint32 0'
  elif [[ -z "${KESTREL_CAPTURE_RESUMED:-}" ]]; then
    dconf reset -f /
  fi
  if [[ -s "$session/favorites.txt" ]]; then
    dconf write /com/lantharos/kestrel/favorite-apps "$(cat "$session/favorites.txt")"
  fi
  case "${KESTREL_CAPTURE_SCHEME:-}" in
    light) dconf write /org/gnome/desktop/interface/color-scheme "'default'" ;;
    dark) dconf write /org/gnome/desktop/interface/color-scheme "'prefer-dark'" ;;
  esac
  if [[ -n "${KESTREL_CAPTURE_TASKBAR:-}" ]]; then
    dconf write /com/lantharos/kestrel/taskbar-arrangement \
      "[('$KESTREL_CAPTURE_TASKBAR-center', ['gust', 'dock']), ('$KESTREL_CAPTURE_TASKBAR-end', ['tray', 'status', 'clock'])]"
  fi
  if [[ "${KESTREL_CAPTURE_VARIANT:-}" == handover ]]; then
    dconf write /com/lantharos/kestrel/lock-screen-transition "'slide'"
    dconf write /com/lantharos/kestrel/desktop/icons true
    dconf write /com/lantharos/kestrel/widgets/placed \
      "'[{\"id\":\"handover\",\"kind\":\"storage\",\"size\":\"small\",\"display\":\"primary\",\"column\":0,\"row\":0,\"options\":{}}]'"
    mkdir -p "$HOME/Desktop"
    printf 'Pack the tent and the stove.\n' > "$HOME/Desktop/Weekend.txt"
  fi
  if [[ -n "${KESTREL_CAPTURE_WALLPAPER:-}" ]]; then
    local uri
    uri="'$(python3 -c 'import pathlib, sys; print(pathlib.Path(sys.argv[1]).resolve().as_uri())' "$KESTREL_CAPTURE_WALLPAPER")'"
    dconf write /org/gnome/desktop/background/picture-uri "$uri"
    dconf write /org/gnome/desktop/background/picture-uri-dark "$uri"
  fi
}

start_system_bus() {
  start dbus-daemon --session --nofork --print-address=3 3> "$session/system-bus"
  wait_until "the stand-in system bus" test -s "$session/system-bus"
  system_bus="$(head -n1 "$session/system-bus")"
  export DBUS_SYSTEM_BUS_ADDRESS="$system_bus"
  dbus-update-activation-environment DBUS_SYSTEM_BUS_ADDRESS
}

start() {
  "$@" &
  pids+=($!)
}

stand_in_power_button() {
  local input="$session/input"
  rm -rf "$input"
  mkdir -p "$input/sys/class/input/event0/device/capabilities" "$input/dev/input"
  printf '10000000000000 0\n' > "$input/sys/class/input/event0/device/capabilities/key"
  mkfifo "$input/dev/input/event0"
  exec {power_button}<> "$input/dev/input/event0"
  export LUFT_INPUT_ROOT="$input"
}

stand_in_cgroups() {
  local cgroups="$session/cgroups" manager
  manager="$(sed -n 's|^0::/\(.*/user@[0-9]*\.service\).*|\1|p' /proc/self/cgroup)"
  rm -rf "$cgroups"
  mkdir -p "$cgroups/$manager/session.slice/kestrel.service" "$cgroups/$manager/app.slice"
  echo $((6 << 30)) > "$cgroups/$manager/memory.low"
  echo $((1 << 30)) > "$cgroups/$manager/session.slice/memory.low"
  export LUFT_CGROUP_ROOT="$cgroups"
}

printer_ready() {
  [[ "$(lpstat -d)" == *Office* ]]
}

ulimit -n "$(ulimit -Hn)"
restore_settings
mkdir -p "$XDG_RUNTIME_DIR/dconf"
install -d -m 700 "$KESTREL_APP_RUNTIME_DIR" "$KESTREL_APP_RUNTIME_DIR/pulse" "$PIPEWIRE_RUNTIME_DIR" "$PULSE_RUNTIME_PATH"
ln -sfn "$XDG_RUNTIME_DIR/dconf" "$KESTREL_APP_RUNTIME_DIR/dconf"
ln -sfn "$PIPEWIRE_RUNTIME_DIR/pipewire-0" "$KESTREL_APP_RUNTIME_DIR/pipewire-0"
ln -sfn "$PULSE_RUNTIME_PATH/native" "$KESTREL_APP_RUNTIME_DIR/pulse/native"
rm -f "$KESTREL_AUTHENTICATE_SOCK" "$KESTREL_READY_SOCK"
start_system_bus
export KESTREL_POST_NETWORK="$session/post-network"
start "$tools/session/postNetwork.sh" start "$KESTREL_POST_NETWORK"
start "$kestrel_bin/kestrel-session-manager"
system_services="$built_fixtures/system/systemBus.js"
[[ "$mode" == setup ]] && system_services="$built_fixtures/setup/systemBus.js"
DBUS_SYSTEM_BUS_ADDRESS="$system_bus" start gjs -m "$system_services"
[[ -n "${KESTREL_SKIP_CUPS:-}" ]] || DBUS_SYSTEM_BUS_ADDRESS="$system_bus" start "$fixtures/session/printServer.sh" "$session/cups" "$CUPS_SERVER"
DBUS_SYSTEM_BUS_ADDRESS="$system_bus" start gjs -m "$built_fixtures/auth/authenticator.js" "$KESTREL_AUTHENTICATE_SOCK"
[[ "$mode" == nested ]] || start pipewire -c "$fixtures/session/pipewire.conf"
gdbus wait --session --timeout 10 org.gnome.SessionManager
gdbus wait --address "$system_bus" --timeout 10 com.lantharos.KestrelChecks
wait_until "the authenticator stand-in" test -S "$KESTREL_AUTHENTICATE_SOCK"
wait_until "the sound server" test -S "$PULSE_RUNTIME_PATH/native"
[[ "$mode" == nested ]] || start "$fixtures/session/soundDefaults.sh"
[[ -n "${KESTREL_SKIP_CUPS:-}" ]] || wait_until "the print server" printer_ready
stand_in_power_button
stand_in_cgroups
DBUS_SYSTEM_BUS_ADDRESS="$system_bus" GIO_USE_VFS=local start "$kestrel_bin/kestrel-settings" \
  --modules a11y,housekeeping,keyboard,memory,network-type,night-light,power,printers,remote-login,sound,timezone,watchdog,xsettings
gdbus wait --session --timeout 10 com.lantharos.Settings
DBUS_SYSTEM_BUS_ADDRESS="$system_bus" start "$kestrel_bin/kestrel-search"
gdbus wait --session --timeout 10 com.lantharos.Search
XDG_RUNTIME_DIR="$KESTREL_APP_RUNTIME_DIR" start python3 "$fixtures/session/portalFrontend.py" "$KESTREL_READY_SOCK" /usr/libexec/xdg-desktop-portal
wait_until "the readiness socket" test -S "$KESTREL_READY_SOCK"
NOTIFY_SOCKET="$KESTREL_READY_SOCK" "$kestrel_bin/kestrel-wrapper" meson devenv -C "$build" "$build/src/kestrel" "$@"
