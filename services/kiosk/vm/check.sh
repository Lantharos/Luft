#!/usr/bin/env bash
set -uo pipefail

kiosk=(com.lantharos.Kiosk1 /com/lantharos/Kiosk1 com.lantharos.Kiosk1)
sign_in=(com.lantharos.SignIn1 /com/lantharos/SignIn1 com.lantharos.SignIn1)
rules=/etc/polkit-1/rules.d/90-kiosk-check.rules
keys=/var/lib/kiosk-check
arrivals=/run/kiosk-check/arrivals
managed=/etc/chromium/policies/managed
config=/run/kiosk-check/greetd.toml
flatpak=/var/lib/flatpak/app/org.example.Flat/x86_64/stable/0123/files/bin/run

say() { echo "kiosk-check: $*" > /dev/console; }
fail() {
  say "FAIL $*"
  journalctl -b -k --no-pager -o cat -g 'avc: +denied' > /dev/console
  journalctl -b -u luft-kiosk -u luft-sign-in -u appguard -u locksmith -u greetd --no-pager -o short-monotonic -n 80 > /dev/console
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
signed_in() { timeout 60 systemd-run --quiet --wait --pipe --user -M "$1@" "${@:2}"; }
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
  /usr/libexec/luft-greeter-service --write-greetd-config "$config" && cat "$config"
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
  [[ ! -e /run/luft/kiosk/browser/luft.json && ! -e "$managed/luft.json" ]] || fail "an app kiosk limits the browser"
  say "ok: the kiosk account exists without a password, signs in by itself and starts over nightly"
}

kiosk_runs_only_its_app() {
  eventually "the kiosk runs its app" runs kiosk /usr/lib/sabine/org.example.Signage/run
  eventually "the kiosk can't run other apps" refused kiosk /usr/lib/sabine/org.example.Other/run
  refused kiosk /usr/lib/luft/apps/com.lantharos.terminal/terminal || fail "the kiosk can run Terminal"
  refused kiosk /usr/lib/luft/apps/com.lantharos.settings/settings || fail "the kiosk can run Settings"
  refused kiosk /usr/lib/luft/apps/com.lantharos.rover/rover || fail "the kiosk can run Rover"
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
  refused desk /usr/lib/luft/apps/com.lantharos.terminal/terminal || fail "a one-app account can run Terminal"
  allowed desk /usr/lib/luft/apps/com.lantharos.rover/rover || fail "a one-app account choosing files in Documents can't run Rover's chooser"
  allowed desk /usr/lib/luft/apps/com.lantharos.settings/settings --version || fail "a one-app account can't run Settings"
  refused desk "$flatpak" || fail "a one-app account runs a Flatpak it isn't allowed"
  signed_in desk unshare --map-auto --setuid 1 /usr/lib/sabine/org.example.Pos/run || fail "a one-app account can't run its app under another user ID"
  ! signed_in desk unshare --map-auto --setuid 1 /usr/lib/sabine/org.example.Other/run 2> /dev/null || fail "a one-app account runs another app under another user ID"
  runs ada /usr/lib/sabine/org.example.Other/run || fail "an administrator can't run other apps"
  say "ok: one-app accounts run their apps, Settings and the file chooser, not Terminal or other apps, from anywhere"
}

no_way_out_without_an_administrator() {
  for method in Authorize Leave Unlock; do
    denied kiosk "$method" || fail "the kiosk gets past $method without an administrator"
    denied desk "$method" || fail "a one-app account gets past $method without an administrator"
  done
  [[ ! -e /run/luft/kiosk/left ]] || fail "the kiosk was left without an administrator"
  refused desk /usr/lib/luft/apps/com.lantharos.terminal/terminal || fail "a one-app account was unlocked without an administrator"
  say "ok: nothing gets out of the kiosk or a one-app session without an administrator"
}

administrator_unlocks() {
  printf 'polkit.addRule(function (action, subject) {\n    if (action.id == "com.lantharos.kiosk.manage" && subject.user == "desk") {\n        return polkit.Result.YES;\n    }\n});\n' > "$rules"
  eventually "an administrator unlocks the one-app account" as desk busctl call "${kiosk[@]}" Unlock
  eventually "an unlocked account runs every app" allowed desk /usr/lib/luft/apps/com.lantharos.terminal/terminal
  as desk busctl call "${kiosk[@]}" Lock || fail "the account can't lock itself again"
  eventually "a locked account is confined again" refused desk /usr/lib/luft/apps/com.lantharos.terminal/terminal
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

plug_in() { systemd-run --quiet --unit="kiosk-check-$1" /usr/libexec/kiosk-check-key "$keys/$1.json"; }
key_found() { busctl call "${sign_in[@]}" FindSecurityKey | grep -q '^bbb true'; }
take_out() { systemctl stop "kiosk-check-$1.service"; }
arrived() { grep -q AdministratorArrived "$arrivals"; }
within() { nsenter -t "$(systemctl show -p MainPID --value "user@$1.service")" -m "${@:2}"; }

administrators_key() {
  printf 'polkit.addRule(function (action, subject) {\n    if (action.id == "com.lantharos.sign-in.enroll" && subject.user == "ada") {\n        return polkit.Result.YES;\n    }\n});\n' > "$rules"
  local enrolled
  plug_in ada
  eventually "the sign-in service finds the stand-in key" key_found
  enrolled="$(runuser -u ada -- timeout 60 busctl call "${sign_in[@]}" AddSecurityKey s kiosk-check 2>&1)" \
    || fail "the administrator can't enroll the stand-in key: $enrolled"
  rm "$rules"
  take_out ada
  [[ "$(busctl call "${sign_in[@]}" Present)" == 'au 0' ]] || fail "the sign-in service finds a key nobody plugged in"
  gdbus monitor --system --dest com.lantharos.Kiosk1 > "$arrivals" &
  local monitor=$!
  systemctl stop luft-sign-in.service
  plug_in foreign
  eventually "plugging in a key asks the sign-in service" systemctl is-active -q luft-sign-in.service
  sleep 3
  ! arrived || fail "a key nobody here enrolled opens the way out"
  take_out foreign
  plug_in ada
  eventually "the administrator's key opens the way out" arrived
  take_out ada
  kill "$monitor"
  say "ok: an administrator's key opens the way out, a key nobody here enrolled doesn't"
}

web_kiosk() {
  local kiosk_uid ada_uid
  kiosk_uid="$(id -u kiosk)" ada_uid="$(id -u ada)"
  sed -i 's|^app = .*|site = "https://intranet.example"|' /etc/luft/policy.d/10-kiosk-check.toml
  eventually "a web kiosk gets a browser policy of its own" grep -q intranet.example /run/luft/kiosk/browser/luft.json
  eventually "the kiosk's systemd binds it over the system's" test -f "/run/systemd/system/user@$kiosk_uid.service.d/luft-kiosk-browser.conf"
  [[ ! -e "$managed/luft.json" ]] || fail "the kiosk's browser policy is the system's, for everyone"
  systemctl start "user@$kiosk_uid.service" "user@$ada_uid.service" || fail "the accounts' systemd doesn't start"
  within "$kiosk_uid" grep -q intranet.example "$managed/luft.json" || fail "the kiosk's programs don't see its browser policy"
  within "$ada_uid" test ! -e "$managed/luft.json" || fail "another account's browser gets the kiosk's site limit"
  [[ "$(within "$kiosk_uid" findmnt -no OPTIONS "$managed")" == ro,* ]] || fail "the kiosk's browser policy isn't read-only"
  [[ "$(stat -c %U /run/luft/kiosk/browser/luft.json)" == root ]] || fail "the kiosk's browser policy doesn't belong to root"
  ! within "$kiosk_uid" setpriv --reuid=kiosk --regid=kiosk --clear-groups sh -c "echo '{}' > $managed/luft.json" 2> /dev/null \
    || fail "the kiosk can change its browser policy"
  ! within "$kiosk_uid" setpriv --reuid=kiosk --regid=kiosk --clear-groups unshare -rm umount "$managed" 2> /dev/null \
    || fail "the kiosk can take its browser policy off"
  systemctl stop "user@$kiosk_uid.service" "user@$ada_uid.service"
  say "ok: a web kiosk's browser policy reaches only the kiosk, which can't change it"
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
  ! grep -qE 'comm="(luft-kiosk|luft-sign-in|appguard|locksmith|useradd)"' <<< "$denied" || fail "SELinux denied the kiosk service something"
  say "ok: SELinux enforcing, nothing of the kiosk's denied"
}

[[ "$(getenforce)" == Enforcing ]] || fail "SELinux isn't enforcing"
mkdir -p "${config%/*}" "${arrivals%/*}"
install -D -m 755 /usr/bin/true "$flatpak"
at_startup
kiosk_runs_only_its_app
one_app_runs_only_its_apps
no_way_out_without_an_administrator
administrator_unlocks
administrators_key
starts_over
leaves
web_kiosk
no_denials
say "PASS everything"
systemctl poweroff
