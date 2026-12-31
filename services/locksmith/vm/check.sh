#!/usr/bin/env bash
set -uo pipefail

policy=/etc/luft/policy.d/10-locksmith-check.toml
database=/etc/dconf/db/luft_policy
rules=/run/polkit-1/rules.d/00-luft-policy.rules
published=/run/luft/policy/policy.json
profile=/run/locksmith-check/profile
watched=/run/locksmith-check/watched
accounts=(org.freedesktop.Accounts /org/freedesktop/Accounts org.freedesktop.Accounts)

say() { echo "locksmith-check: $*" > /dev/console; }
fail() {
  say "FAIL $*"
  cat "$watched" > /dev/console 2>&1
  journalctl -b -k --no-pager -o cat -g 'avc: +denied' > /dev/console
  journalctl -b -u locksmith -u polkit -u trustd --no-pager -o short-monotonic | tail -n 60 > /dev/console
  systemctl poweroff
  exit 1
}

eventually() {
  local label="$1"
  shift
  for _ in $(seq 100); do "$@" && return 0; sleep 0.2; done
  fail "$label"
}

decide() { install -D -m 644 /dev/stdin "$policy" <<< "$1"; }
as_mara() { runuser -u mara -- env DCONF_PROFILE="$profile" "$@"; }
reads() { [[ "$(as_mara dconf read "$1")" == "$2" ]]; }
heard() { grep -q "^$1\$" "$watched"; }

at_startup() {
  [[ -f "$database" && -f "$published" ]] || fail "locksmith didn't write $database and $published at startup"
  [[ ! -e "$rules" ]] || fail "locksmith wrote a polkit rule while the policy decides nothing"
  install -d -m 755 "${profile%/*}"
  printf 'user-db:user\nsystem-db:luft_policy\n' > "$profile"
  : > "$watched"
  chown mara "$watched"
  runuser -u mara -- env DCONF_PROFILE="$profile" dbus-run-session -- sh -c "dconf watch / >> $watched" &
  sleep 2
  say "ok: locksmith keeps an empty database while nothing is decided"
}

session_settings() {
  decide $'[screen-lock]\nlock-after = 120\n[nearby-sharing]\nvisible-to = "no-one"'
  eventually "a running session reads the locked lock delay" reads /org/gnome/desktop/screensaver/lock-delay "uint32 120"
  reads /com/lantharos/luft/post/visibility "'no-one'" || fail "Post's visibility reads $(as_mara dconf read /com/lantharos/luft/post/visibility)"
  eventually "the running session hears the lock delay changed" heard /org/gnome/desktop/screensaver/lock-delay
  heard /com/lantharos/luft/post/visibility || fail "the running session didn't hear Post's visibility changed"
  ! as_mara dbus-run-session -- dconf write /org/gnome/desktop/screensaver/lock-delay "uint32 5" 2> /dev/null \
    || fail "the person could change a lock delay the policy decides"
  [[ "$(stat -c %C "$database")" == *:etc_t:* ]] || fail "$database is labelled $(stat -c %C "$database")"
  : > "$watched"
  decide $'[screen-lock]\nlock-after = 300'
  eventually "a running session reads the new lock delay" reads /org/gnome/desktop/screensaver/lock-delay "uint32 300"
  eventually "the running session hears the change again" heard /org/gnome/desktop/screensaver/lock-delay
  [[ -z "$(as_mara dconf read /com/lantharos/luft/post/visibility)" ]] || fail "Post's visibility stays locked after the policy let it go"
  grep -q '"lock-after":300' "$published" || fail "$published doesn't say what the policy decides: $(cat "$published")"
  say "ok: a running session reads and hears locked settings as the policy changes, and can't change them"
}

create_user() { runuser -u checker -- busctl call "${accounts[@]}" CreateUser ssi policy-made "Policy made" 0; }
refuses_accounts() {
  create_user > /dev/null 2>&1 || return 0
  userdel -r policy-made 2> /dev/null
  return 1
}

account_changes() {
  decide $'[accounts]\nadd = false'
  eventually "locksmith writes the polkit rule" test -f "$rules"
  [[ "$(stat -c %C "$rules")" == *:policykit_var_run_t:* ]] || fail "$rules is labelled $(stat -c %C "$rules")"
  eventually "polkit refuses adding accounts under the policy" refuses_accounts
  rm "$policy"
  eventually "locksmith takes the polkit rule away" test ! -e "$rules"
  eventually "adding accounts works again once the policy is gone" create_user > /dev/null
  userdel -r policy-made 2> /dev/null
  say "ok: the policy keeps accounts from being added through AccountsService, and only while it says so"
}

policy_starts_trustd() {
  systemctl stop trustd.service
  decide $'[encryption]\nrecovery-key-required = true'
  eventually "the policy folder starts trustd" systemctl is-active --quiet trustd.service
  rm "$policy"
  say "ok: the policy starts trustd when it changes"
}

organization() {
  local stick
  decide $'[usb]\nprotection = "off"'
  eventually "USB protection lets the stick in once the policy turns it off" sh -c '[ -b /dev/disk/by-id/usb-*STICK*-0:0 ]'
  stick="$(readlink -f /dev/disk/by-id/usb-*STICK*-0:0)"
  [[ -b "$stick" && "$(blockdev --getro "$stick")" == 0 ]] || fail "the USB stick is read-only before the policy"
  decide "$(cat /usr/share/locksmith-check/organization.toml)"
  chmod 600 "$policy"
  eventually "locksmith raises the device flags" sh -c 'test -f /run/luft/policy/usb-read-only && test -f /run/luft/policy/camera-off'
  eventually "a USB drive turns read-only" sh -c "[ \"\$(blockdev --getro $stick)\" = 1 ]"
  eventually "Bluetooth is masked" sh -c '[ "$(systemctl show -P LoadState bluetooth.service)" = masked ]'
  eventually "the time zone is the policy's" sh -c '[ "$(timedatectl show -P Timezone)" = Europe/Tirane ]'
  reads /org/gnome/desktop/background/picture-uri "'file:///usr/share/backgrounds/locksmith-check.png'" || fail "the wallpaper isn't locked"
  grep -q 'com.lantharos.installer.erase' "$rules" && grep -q 'timedate1.set-timezone' "$rules" || fail "the polkit rules miss erasing or the time zone: $(cat "$rules")"
  eventually "the policy's Wi-Fi network is handed to NetworkManager" sh -c 'nmcli -g NAME connection show | grep -qx "Locksmith Guest"'
  [[ "$(stat -c %a /run/NetworkManager/system-connections/luft-policy-locksmith-guest.nmconnection)" == 600 ]] || fail "the Wi-Fi keyfile can be read by others"
  eventually "the policy's certificate authority is trusted" sh -c "trust list --filter=ca-anchors | grep -q 'Locksmith Check CA'"
  [[ -f /run/luft/policy/share/applications/org.example.Hidden.desktop ]] || fail "the hidden app has no hidden launcher"
  ! grep -q 'never-published' "$published" || fail "the published policy holds the Wi-Fi password"
  rm "$policy"
  eventually "the device flags come down" sh -c '! test -e /run/luft/policy/camera-off'
  eventually "Bluetooth comes back" sh -c '[ "$(systemctl show -P LoadState bluetooth.service)" = loaded ]'
  eventually "the Wi-Fi network goes again" sh -c '! nmcli -g NAME connection show | grep -qx "Locksmith Guest"'
  eventually "the certificate authority is no longer trusted once the policy lets it go" sh -c "! trust list --filter=ca-anchors | grep -q 'Locksmith Check CA'"
  say "ok: devices, Bluetooth, the time zone, the wallpaper, networks, certificates and hidden apps follow the policy, and secrets stay unpublished"
}

no_denials() {
  local denied
  denied="$(journalctl -b -k --no-pager -o cat -g 'avc: +denied')"
  [[ -z "$denied" ]] || echo "$denied" > /dev/console
  ! grep -qE 'comm="(locksmith|dconf|polkitd|trustd|udevadm|systemctl|nmcli|update-ca-trust|p11-kit|timedatectl)"' <<< "$denied" || fail "SELinux denied the policy something"
  say "ok: SELinux enforcing, nothing of the policy's denied"
}

[[ "$(getenforce)" == Enforcing ]] || fail "SELinux isn't enforcing"
at_startup
session_settings
account_changes
policy_starts_trustd
organization
no_denials
say "PASS everything"
systemctl poweroff
