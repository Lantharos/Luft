# shellcheck shell=bash

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
tools="$root/kestrel/tools"
builds="$root/kestrel/run/builds"
built_tools="${KESTREL_BUILT:-}/tools"
built_extensions="${KESTREL_BUILT:-}/extensions"
session_dir="${KESTREL_SESSION_DIR:-$root/kestrel/run/session}"
build="${KESTREL_BUILD:-$root/kestrel/build}"
compositor_prefix="${KESTREL_COMPOSITOR:-$root/kestrel/run/mutter-install}"
compositor="$compositor_prefix/lib"
compositor_data="$compositor_prefix/share"
kestrel_profile="${KESTREL_CARGO_PROFILE:-session}"
kestrel_bin="${KESTREL_BIN_DIR:-$root/target/$kestrel_profile}"
export KESTREL_BIN_DIR="$kestrel_bin"
export KESTREL_CAPTURE_DIR="${KESTREL_CAPTURE_DIR:-$root/kestrel/run/screenshots}"

session_hash() {
  printf '%s' "$1" | sha1sum | cut -c1-"$2"
}

wait_until() {
  local label="$1"
  shift
  for _ in $(seq 200); do
    if "$@" > /dev/null 2>&1; then return 0; fi
    sleep 0.05
  done
  echo "Timed out waiting for $label" >&2
  exit 1
}

require_build() {
  if [[ ! -f "$compositor/libmutter-51.so" ]]; then
    echo "Build Kestrel's compositor first: kestrel/compositor/build.sh" >&2
    exit 1
  fi
}

remove_unused_builds() {
  find "$builds" -mindepth 1 -maxdepth 1 -type d -exec flock --nonblock {} rm -rf {} \;
}

claim_new_build() {
  local built builds_lock
  mkdir -p "$builds"
  exec {builds_lock}< "$builds"
  flock "$builds_lock"
  remove_unused_builds
  built="$(mktemp -d -p "$builds")"
  exec {built_lock}< "$built"
  flock --shared "$built_lock"
  exec {builds_lock}<&-
  export KESTREL_BUILT="$built"
  built_tools="$built/tools"
  built_extensions="$built/extensions"
}

build_extensions() {
  local groups="${1:-}" source id pids=() group
  local needed=" ${KESTREL_EXTENSIONS:-} com.lantharos.Seasons "
  while IFS= read -r group; do
    case "$group" in
      apps:settings*) needed=all; break ;;
      widgets:extensions) needed+="com.lantharos.NowPlaying com.lantharos.Focus com.lantharos.Soundscapes com.lantharos.Reminders " ;;
      desktop:focus) needed+="com.lantharos.Focus com.lantharos.Soundscapes " ;;
      desktop:reminders) needed+="com.lantharos.Reminders com.lantharos.Focus " ;;
      desktop:phosphor*) needed+="com.lantharos.Phosphor " ;;
      desktop:keystrokes|desktop:nowPlaying|desktop:playthings|desktop:soundscapes|desktop:strays|desktop:visualizer|extensions:tailor)
        local name="${group#*:}"
        needed+="com.lantharos.${name^} "
        ;;
    esac
  done <<< "$groups"
  for source in "$root"/extensions/*/build.sh; do
    id="$(sed -n 's/^id = "\(.*\)"$/\1/p' "${source%/*}/extension.toml")"
    if [[ -n "$groups" && "$needed" != all && "$needed" != *" $id "* ]]; then
      continue
    fi
    "$source" "$built_extensions/$id" &
    pids+=($!)
  done
  for id in "${pids[@]}"; do wait "$id"; done
}

build_helpers() {
  local groups="${1:-}"
  local -a packages=(
    -p kestrel-session-manager -p kestrel-settings -p kestrel-search -p kestrel-portal
    -p kestrel-post -p kestrel-wrapper -p luft-calendar-service -p crashd -p luft-crash-reports
  )
  local -a extra=()
  if [[ -z "$groups" ]]; then
    packages+=(
      -p luft-pinentry -p kestrel-openconnect -p kestrel-greeter-service -p peek
      -p luft-accounts-service -p luft-speech-service -p luft-crash-fixture -p luft-cli -p luft-thumbnailer
    )
    extra+=(--features luft-speech-service/recorded-audio)
  else
    local padded=$'\n'"$groups"$'\n'
    [[ "$padded" == *$'\n'keyring:pinentry* ]] && packages+=(-p luft-pinentry)
    [[ "$padded" == *$'\n'network:vpn* ]] && packages+=(-p kestrel-openconnect)
    [[ "$padded" == *$'\n'greeter$'\n'* ]] && packages+=(-p kestrel-greeter-service)
    [[ "$padded" == *$'\n'security:peek* ]] && packages+=(-p peek)
    [[ "$padded" == *$'\n'apps:cloud* ]] && packages+=(-p luft-accounts-service)
    if [[ "$padded" == *$'\n'input:dictation* || "$padded" == *$'\n'apps:settings* ]]; then
      packages+=(-p luft-speech-service)
      extra+=(--features luft-speech-service/recorded-audio)
    fi
    [[ "$padded" == *$'\n'system:crashReports* || "$padded" == *$'\n'apps:settings* ]] && packages+=(-p luft-crash-fixture)
    [[ "$padded" == *$'\n'system:changes* || "$padded" == *$'\n'apps:settings* ]] && packages+=(-p luft-cli)
    [[ "$padded" == *$'\n'apps:rover* ]] && packages+=(-p luft-thumbnailer)
  fi
  glib-compile-schemas "$build/data"
  claim_new_build
  bun "$tools/build.ts" "$KESTREL_BUILT"
  build_extensions "$groups"
  (cd "$root" && cargo build --locked --profile "$kestrel_profile" --quiet "${packages[@]}" "${extra[@]}")
}

dbus_service() {
  local name="$1"
  shift
  printf '[D-BUS Service]\nName=%s\nExec=%s\n' "$name" "$*" > "$XDG_DATA_HOME/dbus-1/services/$name.service"
}

write_dbus_services() {
  local name
  mkdir -p "$XDG_DATA_HOME/dbus-1/services"
  dbus_service org.freedesktop.portal.Documents /usr/bin/env "XDG_RUNTIME_DIR=$KESTREL_APP_RUNTIME_DIR" /usr/libexec/xdg-document-portal
  for name in com.lantharos.Kestrel.Notifications com.lantharos.Kestrel.Screencast; do
    dbus_service "$name" "$(command -v gjs)" -m "$build/ui/$name"
  done
  dbus_service org.freedesktop.Notifications "$(command -v gjs)" -m "$build/ui/com.lantharos.Kestrel.Notifications"
  dbus_service com.lantharos.Kestrel.HotplugSniffer "$build/src/hotplug-sniffer/kestrel-hotplug-sniffer"
  dbus_service com.lantharos.Kestrel.Portal "$kestrel_bin/kestrel-portal"
  dbus_service com.lantharos.Calendar1 "$kestrel_bin/luft-calendar"
  dbus_service com.lantharos.Kestrel.Post "$tools/session/postNetwork.sh" run "$session/post-network" this "$kestrel_bin/kestrel-post"
  dbus_service org.freedesktop.impl.portal.desktop.rover "$(command -v gjs)" -m "$built_tools/fixtures/session/fileChooser.js"
  export LUFT_CRASH_COLLECTOR_POKE="$KESTREL_APP_RUNTIME_DIR/crash-collector.poke"
  dbus_service com.lantharos.CrashCollector1 /bin/sh -c "'DBUS_SYSTEM_BUS_ADDRESS=\$DBUS_SESSION_BUS_ADDRESS STATE_DIRECTORY=$session/crash-collector exec $kestrel_bin/crashd'"
  dbus_service com.lantharos.CrashReports1 /usr/bin/env "LUFT_CRASH_REPORTS_CONFIG=$session/crash-reports.toml" "$kestrel_bin/luft-crash-reports"
  for name in com.lantharos.Keyring1 org.freedesktop.secrets org.freedesktop.portal.IBus org.freedesktop.portal.Desktop \
    org.gtk.vfs.AfcVolumeMonitor org.gtk.vfs.GPhoto2VolumeMonitor org.gtk.vfs.MTPVolumeMonitor; do
    dbus_service "$name" /usr/bin/false
  done
}

mask_host_apps() {
  local fixture="$1" dir entry data_dirs
  IFS=: read -ra data_dirs <<< "$XDG_DATA_DIRS"
  for dir in "${data_dirs[@]}"; do
    [[ "$dir" != "$compositor_data" && -d "$dir/applications" ]] || continue
    while read -r entry; do
      mkdir -p "$fixture/applications/$(dirname "$entry")"
      printf '[Desktop Entry]\nHidden=true\n' > "$fixture/applications/$entry"
    done < <(cd "$dir/applications" && find . -name '*.desktop' -printf '%P\n')
  done
}

use_fixture_desktop() {
  local fixture="$session/fixture" drives="$1"
  rm -rf "$fixture"
  mkdir -p "$fixture/applications" "$drives/TRAVEL"
  mask_host_apps "$fixture"
  python3 "$tools/session/appEntries.py" "$root" "$fixture"
  "$root/os/image/stages/default-apps.sh" "$fixture/applications"
  cp "$tools/fixtures/apps/"*.desktop "$fixture/applications/"
  mkdir -p "$fixture/luft"
  cp -r "$root/os/image/files/usr/share/luft/themes" "$fixture/luft/"
  sed -i "s#/usr/share/backgrounds#$root/os/image/files/usr/share/backgrounds#g" "$fixture"/luft/themes/*/theme.json
  update-desktop-database "$fixture/applications"
  export XDG_DATA_DIRS="$fixture:$XDG_DATA_DIRS"
  printf '%s\n' "['com.lantharos.rover.desktop', 'com.lantharos.draft.desktop', 'com.lantharos.mailman.desktop', 'com.lantharos.terminal.desktop', 'com.lantharos.schelf.desktop', 'com.lantharos.settings.desktop']" > "$session/favorites.txt"
  printf '/dev/luft/system / btrfs rw 0 0\n/dev/luft/travel %s exfat rw 0 0\n' "$drives/TRAVEL" > "$fixture/mounts"
  mkdir -p "$fixture/flatpak" "$XDG_DATA_HOME/sabine"
  printf '{"login_autostart":false}' > "$XDG_DATA_HOME/sabine/service-policy.json"
  export LUFT_MOUNTS="$fixture/mounts" LUFT_SYSTEM_ROOT="$session/state/luft-home/System" LUFT_SAMPLE_SYSTEM=1 FLATPAK_SYSTEM_DIR="$fixture/flatpak" KESTREL_LUFT_APPS="$(realpath -m "$root/target/release")"
}

use_fixture_kiosk() {
  local app=com.lantharos.KestrelChecks.Signage
  printf '[Desktop Entry]\nType=Application\nName=Signage\nExec=%s -m %s\n' "$(command -v gjs)" "$built_tools/fixtures/clients/apps/signage.js" \
    > "$session/fixture/applications/$app.desktop"
  printf '{"kiosk":{"account":"%s","app":"%s","reset-after":2}}' "$(id -un)" "$app" > "$session/policy.json"
}

export_build_paths() {
  export LD_LIBRARY_PATH="$build/src:$build/src/st:$compositor:$compositor/mutter-51${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  export GI_TYPELIB_PATH="$build/src:$build/src/st:$compositor/mutter-51${GI_TYPELIB_PATH:+:$GI_TYPELIB_PATH}"
  export KESTREL_BUILDDIR="$build/src" KESTREL_DATADIR="$build/data" GSETTINGS_SCHEMA_DIR="$build/data:$compositor_data/glib-2.0/schemas"
  export KESTREL_THEME_DIR="$build/data/theme"
  export GVFS_DISABLE_FUSE=1
  unset GSETTINGS_BACKEND GDK_BACKEND
}

copy_host_settings() {
  local section
  for section in background interface input-sources; do
    dconf dump "/org/gnome/desktop/$section/" > "$session/$section.ini"
  done
  dconf read /com/lantharos/kestrel/favorite-apps > "$session/favorites.txt"
}

use_luft_defaults() {
  python3 "$tools/session/luftDefaults.py" "$root" "$session/luft-defaults.d/luft"
  printf '[com/lantharos/kestrel]\ngust-pin-new-apps=false\n' > "$session/luft-defaults.d/checks"
  dconf compile "$session/luft-defaults" "$session/luft-defaults.d"
  printf 'file-db:%s\n' "$session/luft-defaults" >> "$DCONF_PROFILE"
  export LANG=en_US.UTF-8 TZ=UTC
  unset LANGUAGE "${!LC_@}"
}

place_extensions() {
  local development="$session/extensions/development" store="$session/extensions/store" sandboxed="$session/extensions/sandboxed" unreviewed="$session/extensions/unreviewed" record="$session/extensions/installed" id
  mkdir -p "$development" "$store" "$sandboxed" "$unreviewed"
  touch "$record"
  for id in com.lantharos.Seasons ${KESTREL_EXTENSIONS:-}; do
    grep -qxF "$id" "$record" && continue
    cp -r "$built_extensions/$id" "$development/"
    echo "$id" >> "$record"
  done
  export KESTREL_DEVELOPMENT_EXTENSIONS="$development" KESTREL_STORE_EXTENSIONS="$store" KESTREL_SANDBOXED_STORE_EXTENSIONS="$sandboxed" KESTREL_UNREVIEWED_EXTENSIONS="$unreviewed"
  export KESTREL_POLICY="$session/policy.json"
}

prepare_session() {
  session="$1"
  local mode="$2" data_path="$compositor_data:/usr/local/share:/usr/share" cursors=/usr/share/icons:/usr/share/pixmaps
  mkdir -p "$session"/{config,data,cache,state}
  if [[ "$mode" == nested ]]; then
    copy_host_settings
    data_path="${XDG_DATA_HOME:-$HOME/.local/share}:$compositor_data:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
    cursors="$HOME/.local/share/icons:$HOME/.icons:$cursors"
  fi

  export XDG_DATA_DIRS="$data_path"
  export XDG_CONFIG_HOME="$session/config" XDG_DATA_HOME="$session/data" XDG_STATE_HOME="$session/state"
  cache_link="${XDG_RUNTIME_DIR:-/tmp}/kestrel-cache-$(session_hash "$session" 12)"
  ln -sfn "$session/cache" "$cache_link"
  export XDG_CACHE_HOME="$cache_link"
  export KESTREL_APP_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/tmp}/ka-$(session_hash "$session" 8)"
  printf 'user-db:kestrel_%s\nfile-db:%s\n' "$(session_hash "$session" 12)" "$build/data/dconf/kestrel" > "$session/dconf-profile"
  export DCONF_PROFILE="$session/dconf-profile"
  export XCURSOR_PATH="$XDG_DATA_HOME/icons:$cursors"
  mkdir -p "$session/data/fonts"
  ln -sfn "$build/data/fonts" "$session/data/fonts/luft"
  mkdir -p "$session/data/icons"
  ln -sfn "$root/kestrel/symbols/theme" "$session/data/icons/Mochi"
  mkdir -p "$session/data/sounds"
  ln -sfn "$root/kestrel/engine/data/sounds/luft" "$session/data/sounds/luft"
  write_dbus_services
  mkdir -p "$session/data/xdg-desktop-portal/portals" "$session/config/xdg-desktop-portal"
  ln -sfn "$root/kestrel/engine/data/session/kestrel.portal" "$session/data/xdg-desktop-portal/portals/kestrel.portal"
  ln -sfn "$root/kestrel/engine/data/session/kestrel-portal.portal" "$session/data/xdg-desktop-portal/portals/kestrel-portal.portal"
  ln -sfn "$root/kestrel/engine/data/session/kestrel-portals.conf" "$session/config/xdg-desktop-portal/kestrel-portals.conf"
  ln -sfn "$root/apps/system/rover/data/rover.portal" "$session/data/xdg-desktop-portal/portals/rover.portal"
  export_build_paths
  place_extensions
  [[ "$mode" == nested ]] || use_luft_defaults
}
