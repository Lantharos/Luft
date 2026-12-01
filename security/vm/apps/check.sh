#!/usr/bin/env bash
set -uo pipefail

policy=/etc/luft/policy.d/10-appguard-check.toml
hidden=/run/luft/policy/share/applications
flatpak=/var/lib/flatpak/app/org.example.Flat/x86_64/stable/0123/files/bin/run
own_flatpak=/home/pat/.local/share/flatpak/app/org.example.Flat/x86_64/stable/4567/files/bin/run

say() { echo "appguard-check: $*" > /dev/console; }
fail() {
  say "FAIL $*"
  journalctl -b -k --no-pager -o cat -g 'avc: +denied' > /dev/console
  journalctl -b -u appguard -u locksmith --no-pager -o short-monotonic | tail -n 40 > /dev/console
  systemctl poweroff
  exit 1
}

eventually() {
  local label="$1"
  shift
  for _ in $(seq 100); do "$@" && return 0; sleep 0.2; done
  fail "$label"
}

as() { runuser -u "$1" -- "${@:2}"; }
runs() { as "$1" "${@:2}" 2> /dev/null; }
refused() {
  local answer
  answer="$(as "$1" "${@:2}" 2>&1)" && return 1
  grep -q 'Operation not permitted' <<< "$answer" || { say "answered: $answer"; return 1; }
}

before() {
  install -D -m 755 /usr/share/appguard-check/flatpak-run "$flatpak"
  as pat install -D -m 755 /usr/bin/true "$own_flatpak"
  runs pat /usr/lib/game/run || fail "the game doesn't run before anything is blocked"
  say "ok: nothing is held back while the policy blocks nothing"
}

blocking() {
  install -D -m 644 /dev/stdin "$policy" <<< $'[apps]\nblocked = ["org.example.Game", "org.example.Tool", "org.example.Sabine", "org.example.Flat"]'
  eventually "the game's folder is held back" refused pat /usr/lib/game/run
  refused pat /usr/bin/game-tool || fail "a program in a shared folder isn't held back"
  runs pat /usr/bin/true || fail "other programs in the same folder are held back too"
  refused pat /usr/lib/sabine/org.example.Sabine/run || fail "a Sabine app's folder isn't held back"
  refused pat "$flatpak" || fail "a Flatpak installed for everyone isn't held back"
  refused pat "$own_flatpak" || fail "a Flatpak in the person's own folder isn't held back"
  ! runs pat /lib64/ld-linux-x86-64.so.2 /usr/lib/game/run || fail "loading the game through the dynamic loader works"
  runs ada /usr/lib/game/run || fail "an administrator can't run a blocked app"
  runs ada "$flatpak" || fail "an administrator can't run a blocked Flatpak"
  /usr/lib/game/run || fail "root can't run a blocked app"
  say "ok: blocked apps don't run for others, from anywhere, however they're started, and do for administrators"
}

hiding() {
  eventually "locksmith hides blocked apps" test -f "$hidden/org.example.Game.desktop"
  grep -q '^Hidden=true$' "$hidden/org.example.Game.desktop" || fail "the hidden launcher isn't marked hidden"
  install -D -m 644 /dev/stdin "$policy" <<< $'[apps]\nhidden = ["org.example.Tool"]'
  eventually "locksmith hides only what the policy now hides" sh -c "test -f $hidden/org.example.Tool.desktop && test ! -e $hidden/org.example.Game.desktop"
  eventually "the game runs again once nothing is blocked" runs pat /usr/lib/game/run
  runs pat /usr/bin/game-tool || fail "a hidden app doesn't run"
  say "ok: hidden apps leave the menus and still run; unblocking takes effect at once"
}

administrators_change() {
  install -D -m 644 /dev/stdin "$policy" <<< $'[apps]\nblocked = ["org.example.Game"]'
  eventually "the game is held back again" refused pat /usr/lib/game/run
  usermod -aG wheel pat
  eventually "a new administrator runs blocked apps" runs pat /usr/lib/game/run
  gpasswd -d pat wheel > /dev/null
  eventually "someone who's no longer an administrator is held back again" refused pat /usr/lib/game/run
  rm "$policy"
  say "ok: who counts as an administrator follows the group as it changes"
}

no_denials() {
  local denied
  denied="$(journalctl -b -k --no-pager -o cat -g 'avc: +denied')"
  [[ -z "$denied" ]] || echo "$denied" > /dev/console
  ! grep -qE 'comm="(appguard|locksmith)"' <<< "$denied" || fail "SELinux denied appguard or locksmith something"
  say "ok: SELinux enforcing, nothing of appguard's denied"
}

[[ "$(getenforce)" == Enforcing ]] || fail "SELinux isn't enforcing"
before
blocking
hiding
administrators_change
no_denials
say "PASS everything"
systemctl poweroff
