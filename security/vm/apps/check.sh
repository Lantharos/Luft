#!/usr/bin/env bash
set -uo pipefail

policy=/etc/luft/policy.d/10-appguard-check.toml
hidden=/run/luft/policy/share/applications
flatpak=/var/lib/flatpak/app/org.example.Flat/x86_64/stable/0123/files/bin/run
own_flatpak=/home/pat/.local/share/flatpak/app/org.example.Flat/x86_64/stable/4567/files/bin/run
everyones=/var/lib/flatpak/app/org.example.Everyone/x86_64/stable/89ab/files/bin/run
personal=/home/pat/.local/share/flatpak/app/org.example.Mine/x86_64/stable/cdef/files/bin/run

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

maps() {
  as "$1" python3 -c '
import ctypes, os, sys
READ, EXECUTE, PRIVATE = 1, 4, 2
size = ctypes.c_size_t(4096)
libc = ctypes.CDLL(None)
libc.mmap.restype = ctypes.c_void_p
at = ctypes.c_void_p(libc.mmap(None, size, READ, PRIVATE, os.open(sys.argv[1], os.O_RDONLY), ctypes.c_long(0)))
sys.exit(libc.mprotect(at, size, READ | EXECUTE) != 0)
' "$2"
}

attached() { ls -l "/proc/$(systemctl show -P MainPID appguard)/fd" | grep -q bpf; }

before() {
  install -D -m 755 /usr/share/appguard-check/flatpak-run "$flatpak"
  as pat install -D -m 755 /usr/bin/true "$own_flatpak"
  runs pat /usr/lib/game/run || fail "the game doesn't run before anything is blocked"
  ! attached || fail "appguard attached something while the policy blocks nothing"
  say "ok: nothing is held back or attached while the policy blocks nothing"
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
  ! maps pat /usr/lib/game/run || fail "the game can be made executable once it's in memory"
  maps pat /usr/bin/true || fail "other programs can't be made executable in memory"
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

system_only() {
  local place
  as pat cp /usr/lib/game/run /home/pat/game
  as pat install -D -m 755 /usr/bin/true /home/pat/bin/interpreter
  install -D -m 755 -o pat -g pat /dev/stdin /home/pat/hello.sh <<< $'#!/bin/sh\nexit 0'
  as pat install -D -m 755 /usr/bin/true "$personal"
  as ada install -D -m 755 /usr/bin/true /home/ada/tool
  install -D -m 755 /usr/share/appguard-check/flatpak-run "$everyones"
  for place in /tmp /var/tmp /dev/shm; do as pat cp /usr/bin/true "$place/pat-true"; done
  runs pat /home/pat/game || fail "a copied program doesn't run before the policy"
  install -D -m 644 /dev/stdin "$policy" <<< $'[apps]\ndownloaded = false'
  eventually "a copied program is held back" refused pat /home/pat/game
  refused pat /home/pat/bin/interpreter || fail "a downloaded program in the home folder runs"
  refused pat /home/pat/hello.sh || fail "a script in the home folder runs"
  refused pat /usr/share/appguard-check/own-interpreter || fail "a system script runs with a downloaded interpreter"
  ! runs pat /lib64/ld-linux-x86-64.so.2 /home/pat/game || fail "the dynamic loader runs a copied program"
  refused pat "$personal" || fail "a Flatpak the person installed runs"
  for place in /tmp /var/tmp /dev/shm; do
    refused pat "$place/pat-true" || fail "a program in $place runs"
  done
  runs pat "$everyones" || fail "a Flatpak installed for everyone doesn't run"
  runs pat /usr/bin/true || fail "the system's programs don't run"
  runs pat /usr/lib/game/run || fail "an app in the image doesn't run"
  runs ada /home/ada/tool || fail "an administrator's own program doesn't run"
  /home/pat/game || fail "root can't run a program in a home folder"
  [[ "$(as pat luft policy)" == *'apps.downloaded = false'* ]] || fail "luft policy doesn't show that only the system's programs run"
  rm "$policy"
  eventually "programs in the home folder run again once the policy allows them" runs pat /home/pat/game
  eventually "appguard detaches once the policy holds nothing back" sh -c '! ls -l "/proc/$(systemctl show -P MainPID appguard)/fd" | grep -q bpf'
  say "ok: only the system's programs and Flatpaks for everyone run, however others are started, but for administrators; nothing stays attached after"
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
system_only
no_denials
say "PASS everything"
systemctl poweroff
