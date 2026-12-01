#!/usr/bin/env bash
set -uo pipefail

kiosk=(com.lantharos.Kiosk1 /com/lantharos/Kiosk1 com.lantharos.Kiosk1)
rules=/etc/polkit-1/rules.d/90-kiosk-check.rules
config=/run/kiosk-check/greetd.toml
flatpak=/var/lib/flatpak/app/org.example.Flat/x86_64/stable/0123/files/bin/run

say() { echo "kiosk-check: $*" > /dev/console; }
fail() {
  say "FAIL $*"
  journalctl -b -k --no-pager -o cat -g 'avc: +denied' > /dev/console
  journalctl -b -u luft-kiosk -u appguard -u locksmith -u greetd --no-pager -o short-monotonic -n 80 > /dev/console
  systemctl poweroff
  exit 1
}

eventually() {
  local label="$1"
  shift
  for _ in $(seq 100); do "$@" && return 0; sleep 0.2; done
  fail "$label"
}

as() { runuser -u "$1" -- timeout 10 "${@:2}"; }
allowed() {
  local answer
  answer="$(as "$1" "${@:2}" 2>&1)"
  ! grep -q 'Operation not permitted' <<< "$answer"
}
runs() { as "$1" "${@:2}" 2> /dev/null; }
refused() {
  local answer
  answer="$(as "$1" "${@:2}" 2>&1)" && return 1
  grep -q 'Operation not permitted' <<< "$answer" || { say "answered: $answer"; return 1; }
}
asks() { as "$1" busctl call "${kiosk[@]}" "$2" 2>&1; }
denied() {
  local answer
  answer="$(asks "$1" "$2")" && return 1
  grep -qiE 'not authorized|authentication|allowed' <<< "$answer" || { say "answered: $answer"; return 1; }
}
greeter_config() {
  /usr/libexec/kestrel-greeter-service --write-greetd-config "$config" && cat "$config"
}
signs_in_kiosk() { greeter_config | grep -q '^user = "kiosk"$'; }
greetd_run() { systemctl show greetd.service -p InvocationID --value; }

at_startup() {
  eventually "the kiosk service makes the kiosk account" id kiosk
  passwd -S kiosk | grep -qE '^kiosk (L|LK|NP) ' || fail "the kiosk account has a password: $(passwd -S kiosk)"
  systemctl is-active -q luft-kiosk.service || fail "the kiosk service isn't running"
  signs_in_kiosk || fail "the login screen doesn't sign the kiosk in by itself: $(cat "$config")"
  systemctl list-timers luft-kiosk-reset.timer --no-pager | grep -q '03:00:00' || fail "there's no nightly reset at 03:00"
  grep -q 'org.freedesktop.udisks2.' /run/polkit-1/rules.d/00-luft-policy.rules || fail "the kiosk can still reach drives"
  [[ "$(cat /run/luft/policy/browser.json)" == '{}' ]] || fail "an app kiosk limits the browser"
  say "ok: the kiosk account exists without a password, signs in by itself and starts over nightly"
}

kiosk_runs_only_its_app() {
  eventually "the kiosk runs its app" runs kiosk /usr/lib/sabine/org.example.Signage/run
  eventually "the kiosk can't run other apps" refused kiosk /usr/lib/sabine/org.example.Other/run
  refused kiosk /usr/lib/sabine/com.lantharos.terminal/terminal || fail "the kiosk can run Terminal"
  refused kiosk /usr/lib/sabine/com.lantharos.settings/settings || fail "the kiosk can run Settings"
  refused kiosk /usr/lib/sabine/com.lantharos.rover/rover || fail "the kiosk can run Rover"
  refused kiosk "$flatpak" || fail "the kiosk can run a Flatpak it isn't allowed"
  runs kiosk /usr/bin/true || fail "the kiosk can't run what its session needs"
  say "ok: the kiosk runs its app and what its session needs, nothing else"
}

one_app_runs_only_its_apps() {
  local own=/home/desk/.local/share/sabine/apps
  as desk install -D -m 755 /usr/bin/true "$own/org.example.Pos/install/run"
  as desk install -D -m 755 /usr/bin/true "$own/org.example.Store/install/run"
  runs desk /usr/lib/sabine/org.example.Pos/run || fail "a one-app account can't run its app"
  runs desk "$own/org.example.Pos/install/run" || fail "a one-app account can't run its app from the store"
  refused desk /usr/lib/sabine/org.example.Other/run || fail "a one-app account runs another app"
  refused desk "$own/org.example.Store/install/run" || fail "a one-app account runs another store app it installed"
  refused desk /usr/lib/sabine/com.lantharos.terminal/terminal || fail "a one-app account can run Terminal"
  allowed desk /usr/lib/sabine/com.lantharos.rover/rover || fail "a one-app account choosing files in Documents can't run Rover's chooser"
  allowed desk /usr/lib/sabine/com.lantharos.settings/settings --version || fail "a one-app account can't run Settings"
  refused desk "$flatpak" || fail "a one-app account runs a Flatpak it isn't allowed"
  runs ada /usr/lib/sabine/org.example.Other/run || fail "an administrator can't run other apps"
  say "ok: one-app accounts run their apps, Settings and the file chooser, not Terminal or other apps, from anywhere"
}

no_way_out_without_an_administrator() {
  for method in Authorize Leave Unlock; do
    denied kiosk "$method" || fail "the kiosk gets past $method without an administrator"
    denied desk "$method" || fail "a one-app account gets past $method without an administrator"
  done
  [[ ! -e /run/luft/kiosk/left ]] || fail "the kiosk was left without an administrator"
  refused desk /usr/lib/sabine/com.lantharos.terminal/terminal || fail "a one-app account was unlocked without an administrator"
  say "ok: nothing gets out of the kiosk or a one-app session without an administrator"
}

administrator_unlocks() {
  printf 'polkit.addRule(function (action, subject) {\n    if (action.id == "com.lantharos.kiosk.manage" && subject.user == "desk") {\n        return polkit.Result.YES;\n    }\n});\n' > "$rules"
  eventually "an administrator unlocks the one-app account" as desk busctl call "${kiosk[@]}" Unlock
  eventually "an unlocked account runs every app" allowed desk /usr/lib/sabine/com.lantharos.terminal/terminal --version
  as desk busctl call "${kiosk[@]}" Lock || fail "the account can't lock itself again"
  eventually "a locked account is confined again" refused desk /usr/lib/sabine/com.lantharos.terminal/terminal
  rm "$rules"
  say "ok: an administrator lets a one-app account out until it locks again"
}

starts_over() {
  local before
  as kiosk install -D -m 644 /dev/null /home/kiosk/Documents/visitor.txt
  as kiosk install -D -m 755 /usr/bin/true /home/kiosk/.local/share/flatpak/app/org.example.Signage/run
  rm -f /home/kiosk/.bashrc
  before="$(greetd_run)"
  as kiosk busctl call "${kiosk[@]}" Restart || fail "the kiosk can't start itself over"
  eventually "starting over clears what visitors left" test ! -e /home/kiosk/Documents/visitor.txt
  eventually "and signs the kiosk in again" sh -c "[ \"\$(systemctl show greetd.service -p InvocationID --value)\" != '$before' ]"
  [[ -f /home/kiosk/.bashrc ]] || fail "starting over doesn't bring the skeleton back"
  [[ "$(stat -c %U /home/kiosk/.bashrc)" == kiosk ]] || fail "the skeleton's files don't belong to the kiosk"
  [[ -x /home/kiosk/.local/share/flatpak/app/org.example.Signage/run ]] || fail "starting over removes the kiosk's installed apps"
  say "ok: starting over clears the kiosk's home, keeps its apps and signs it in again"
}

leaves() {
  busctl call "${kiosk[@]}" Leave || fail "an administrator can't leave the kiosk"
  [[ -e /run/luft/kiosk/left ]] || fail "leaving isn't noted"
  ! signs_in_kiosk || fail "the login screen still signs the kiosk in after leaving it"
  ! asks kiosk Restart > /dev/null || fail "a kiosk that was left starts over"
  say "ok: leaving the kiosk shows the login screen until the computer starts again"
}

no_denials() {
  local denied
  denied="$(journalctl -b -k --no-pager -o cat -g 'avc: +denied')"
  [[ -z "$denied" ]] || echo "$denied" > /dev/console
  ! grep -qE 'comm="(luft-kiosk|appguard|locksmith|useradd)"' <<< "$denied" || fail "SELinux denied the kiosk service something"
  say "ok: SELinux enforcing, nothing of the kiosk's denied"
}

[[ "$(getenforce)" == Enforcing ]] || fail "SELinux isn't enforcing"
mkdir -p "${config%/*}"
install -D -m 755 /usr/bin/true "$flatpak"
at_startup
kiosk_runs_only_its_app
one_app_runs_only_its_apps
no_way_out_without_an_administrator
administrator_unlocks
starts_over
leaves
no_denials
say "PASS everything"
systemctl poweroff
