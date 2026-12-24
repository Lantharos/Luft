#!/usr/bin/env bash
set -euo pipefail

desktop="$(cd "$(dirname "$0")" && pwd)"
luft="$(cd "$desktop/.." && pwd)"
destdir="$1"
work="${2:-${LUFT_BUILD:-/var/tmp/luft-build}/desktop}"

mkdir -p "$work"

read_list() {
  tr -s '[:space:]' ' ' <"$1" | sed 's/^ //; s/ $//'
}

allowed="$(read_list "$desktop/launch/allowed.list")"
development="$(read_list "$desktop/launch/development.list")"
unsafe="$(read_list "$luft/packages/identity/unsafe.list")"

subst() {
  sed \
    -e 's|@bindir@|/usr/bin|g' \
    -e 's|@datadir@|/usr/share|g' \
    -e 's|@libexecdir@|/usr/libexec|g' \
    -e 's|@pkgdatadir@|/usr/share/luft|g' \
    -e 's|@schemadir@|/usr/share/glib-2.0/schemas|g' \
    -e 's|@GETTEXT_PACKAGE@|luft|g' \
    -e "s|@unsafe_environment@|$unsafe|g" \
    "$1"
}

install_subst() {
  local mode="$1" src="$2" dst="$3"
  install -Dm"$mode" /dev/stdin "$dst" < <(subst "$src")
}

# Build C helpers
cc -O2 -Wall -Wextra \
  "-DLUFT_ALLOWED_ENVIRONMENT=\"$allowed\"" \
  "-DLUFT_DEVELOPMENT_ENVIRONMENT=\"$development\"" \
  "-DLUFT_UNSAFE_ENVIRONMENT=\"$unsafe\"" \
  "$desktop/launch/environment.c" "$desktop/launch/luft-launch.c" \
  -o "$work/luft-launch"
install -Dm755 "$work/luft-launch" "$destdir/usr/libexec/luft-launch"

# shellcheck disable=SC2046
cc -O2 -Wall -Wextra \
  $(pkg-config --cflags json-glib-1.0) \
  "$desktop/authenticate/main.c" "$desktop/authenticate/protocol.c" \
  $(pkg-config --libs json-glib-1.0) -lpam \
  -o "$work/luft-authenticate"
install -Dm755 "$work/luft-authenticate" "$destdir/usr/libexec/luft-authenticate"

cc -O2 -shared -fPIC -Wall -Wextra \
  '-DLUFT_AUTHENTICATE="/usr/libexec/luft-authenticate"' \
  "$desktop/authenticate/pam_luft_authenticate.c" \
  -lpam -o "$work/pam_luft_authenticate.so"
install -Dm755 "$work/pam_luft_authenticate.so" "$destdir/usr/lib64/security/pam_luft_authenticate.so"

# Fonts, sounds, dconf, emoji & character data
install -Dm644 "$desktop"/data/fonts/*.{otf,ttf,txt} -t "$destdir/usr/share/fonts/luft"
install -d "$destdir/usr/share/sounds"
cp -a "$desktop/data/sounds/luft" "$destdir/usr/share/sounds/luft"

dconf compile "$work/luft.dconf" "$desktop/data/dconf/defaults"
install -Dm644 "$work/luft.dconf" "$destdir/usr/share/luft/dconf/luft"
install -Dm644 "$desktop/data/dconf/defaults/desktop" "$destdir/usr/share/luft/dconf/defaults.ini"

install -Dm644 "$desktop/data/characters.json" "$destdir/usr/share/luft/characters.json"
for icon in computer phone send server terminal web; do
  install -Dm644 "$desktop/data/post/$icon.svg" "$destdir/usr/share/luft/post-$icon.svg"
done

cldr=/usr/share/unicode/cldr/common
if [[ ! -d "$cldr/annotations" ]]; then
  echo "Emoji search needs the emoji names. On Fedora: sudo dnf install cldr-emoji-annotation" >&2
  exit 1
fi
bun "$desktop/tools/unicode/annotationData.ts" \
  "$cldr" "$desktop/data/emoji.json" "$desktop/data/characters.json" \
  "$work/emoji-annotations" "$work/emoji-annotations.d"
install -d "$destdir/usr/share/luft"
rm -rf "$destdir/usr/share/luft/emoji-annotations"
cp -a "$work/emoji-annotations" "$destdir/usr/share/luft/emoji-annotations"

# Keybindings and GSettings schemas
install -Dm644 "$desktop"/data/keybindings/50-luft-*.xml -t "$destdir/usr/share/gnome-control-center/keybindings"
install_subst 644 "$desktop/data/schemas/com.lantharos.luft.gschema.xml.in" \
  "$destdir/usr/share/glib-2.0/schemas/com.lantharos.luft.gschema.xml"
install -Dm644 "$desktop"/data/schemas/com.lantharos.luft.*.gschema.xml -t "$destdir/usr/share/glib-2.0/schemas"

# Session launchers, portal config, and systemd user units
install_subst 644 "$desktop/data/session/luft.desktop.in" "$destdir/usr/share/wayland-sessions/luft.desktop"
install_subst 755 "$desktop/data/session/luft-greeter.in" "$destdir/usr/bin/luft-greeter"
install_subst 755 "$desktop/data/session/luft-session.in" "$destdir/usr/bin/luft-session"

for unit in kestrel.service kestrel-setup.service; do
  install_subst 644 "$desktop/data/$unit.in" "$destdir/usr/lib/systemd/user/$unit"
done
for unit in luft-session-manager.service luft-settings.service luft-search.service luft-post.service; do
  install_subst 644 "$desktop/data/session/$unit.in" "$destdir/usr/lib/systemd/user/$unit"
done
install_subst 644 "$desktop/data/session/com.lantharos.Luft.Post.service.in" \
  "$destdir/usr/share/dbus-1/services/com.lantharos.Luft.Post.service"

for prefix in kestrel- luft-; do
  install_subst 644 "$desktop/data/session/luft-environment.conf.in" \
    "$destdir/usr/lib/systemd/user/$prefix.service.d/50-luft-environment.conf"
done

install -Dm644 "$desktop/data/session/luft-session.target" "$desktop/data/session/luft-setup.target" \
  -t "$destdir/usr/lib/systemd/user"
install -Dm644 "$desktop/data/session/luft-portals.conf" -t "$destdir/usr/share/xdg-desktop-portal"

for kind in scope service; do
  install -Dm644 "$desktop/data/session/app-$kind-limits.conf" \
    "$destdir/usr/lib/systemd/user/app-.$kind.d/50-luft-limits.conf"
done
for unit in app-.scope app-.service sabine.service; do
  install -Dm644 "$desktop/data/session/app-session.conf" \
    "$destdir/usr/lib/systemd/user/$unit.d/50-luft-session.conf"
done
install -Dm644 "$desktop/data/session/session-slice.conf" \
  "$destdir/usr/lib/systemd/user/session.slice.d/50-luft-session.conf"
for service in dbus-broker pipewire pipewire-pulse wireplumber xdg-desktop-portal; do
  install -Dm644 "$desktop/data/session/session-service.conf" \
    "$destdir/usr/lib/systemd/user/$service.service.d/50-luft-session.conf"
done
for kind in service socket; do
  install -Dm644 "$desktop/data/session/sabine-session.conf" \
    "$destdir/usr/lib/systemd/user/sabine-runtime@.$kind.d/50-luft-session.conf"
done
install -Dm644 "$desktop/data/session/sabine-graphics.conf" \
  "$destdir/usr/lib/systemd/user/sabine-runtime@.service.d/50-luft-graphics.conf"
install -Dm644 "$desktop/data/session/portal-after-setup.conf" \
  "$destdir/usr/lib/systemd/user/xdg-desktop-portal.service.d/50-luft-setup.conf"

# System units and rules
install_subst 644 "$desktop/data/system/luft-authenticate@.service.in" \
  "$destdir/usr/lib/systemd/system/luft-authenticate@.service"
install -Dm644 "$desktop/data/system/luft-authenticate.socket" -t "$destdir/usr/lib/systemd/system"
install -Dm644 "$desktop/data/system/geoclue.conf" "$destdir/etc/geoclue/conf.d/90-luft.conf"
install -Dm644 "$desktop/data/system/com.lantharos.Roof.Extensions.desktop" -t "$destdir/usr/share/applications"
install -Dm644 "$desktop/data/system/50-luft-drives.rules" -t "$destdir/usr/share/polkit-1/rules.d"
install -Dm644 "$desktop/data/system/65-luft-internal-ext4.rules" -t "$destdir/usr/lib/udev/rules.d"

for skill in "$desktop"/skills/*; do
  install -Dm644 "$skill/SKILL.md" "$destdir/usr/share/luft/skills/${skill##*/}/SKILL.md"
done
