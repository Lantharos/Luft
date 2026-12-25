#!/usr/bin/env bash
set -uo pipefail

BUS=(com.lantharos.Packages1 /com/lantharos/Packages1 com.lantharos.Packages1)
RULE=/run/polkit-1/rules.d/50-luft-system-packages-check.rules
STATE=/var/lib/luft/system-packages
CACHE=/var/cache/luft/system-packages
REQUESTED=$STATE/packages
ACCOUNT=luft
MISSING=luft-check-no-such-package
APP_WATCH=/run/luft-system-packages-check-app

report() { echo "luft-system-packages-check: $*" > /dev/ttyS0; }
fail() {
  report "FAIL $*"
  journalctl -b -u packager.service -u 'luft-system-packages-*' --no-pager -n 60 > /dev/ttyS0
  systemctl poweroff --no-block
  exit 1
}
pass() { report "PASS $*"; }

call() { busctl --system --timeout=1800 call "${BUS[@]}" "$@"; }
as_person() { runuser -u "$ACCOUNT" -- busctl --system --timeout=1800 call "${BUS[@]}" "$@"; }
install() { as_person Install as "$#" "$@"; }
remove() { as_person Remove as "$#" "$@"; }
listed() {
  busctl --system --json=short call "${BUS[@]}" List |
    python3 -c "import json, sys; print(eval(sys.argv[1], {'packages': json.loads(json.load(sys.stdin)['data'][0])}))" "$1"
}

# The check signs nobody in, so the folders stand in for the ones of the machine volume.
attach() {
  mkdir -p "$STATE" "$CACHE"
  mount --bind "$STATE" "$STATE" && mount --bind "$CACHE" "$CACHE" || fail "the folders for the packages couldn't be attached"
  restorecon "$STATE" "$CACHE"
}

allowed() { runuser -u "$ACCOUNT" -- sh -c "exec pkcheck --action-id $1 --process \$\$" > /dev/null 2>&1; }

# Lets the account change plain packages only, or with "change" any, as if it were
# signed in at the computer and, for the second, an administrator had typed a password.
grant() {
  local actions='"com.lantharos.packages.tools"' wanted=no found
  if [[ "${1:-}" == change ]]; then
    actions+=', "com.lantharos.packages.change"'
    wanted=yes
  fi
  printf 'polkit.addRule(function (action, subject) {\n  if (subject.user != "%s" || action.id.indexOf("com.lantharos.packages.") != 0) return polkit.Result.NOT_HANDLED;\n  return [%s].indexOf(action.id) >= 0 ? polkit.Result.YES : polkit.Result.NO;\n});\n' \
    "$ACCOUNT" "$actions" > "$RULE"
  for _ in $(seq 40); do
    found=no
    allowed com.lantharos.packages.change && found=yes
    allowed com.lantharos.packages.tools && [[ "$found" == "$wanted" ]] && return 0
    sleep 0.25
  done
  fail "polkit didn't take the check's rule"
}

refused() {
  local expected="$1" answer
  shift
  answer="$("$@" 2>&1)" && fail "$* was let through"
  [[ "$answer" == *"$expected"* ]] || fail "$* was refused for another reason: $answer"
}

merged() { [[ -e "$1" ]] || fail "$1 isn't there"; }
absent() { [[ ! -e "$1" ]] || fail "$1 is there"; }
requested() { grep -qx "$1" "$REQUESTED" 2>/dev/null; }

implicit() { pkaction --verbose --action-id "$1" | sed -n "s/^ *implicit $2: *//p"; }

defaults() {
  [[ "$(implicit com.lantharos.packages.tools any) $(implicit com.lantharos.packages.tools inactive) $(implicit com.lantharos.packages.tools active)" == "auth_admin auth_admin yes" ]] ||
    fail "the plain action has other defaults: $(pkaction --verbose --action-id com.lantharos.packages.tools)"
  [[ "$(implicit com.lantharos.packages.change active)" == auth_admin_keep ]] ||
    fail "the change action no longer asks for a password"
  pass "only someone signed in at the computer changes plain packages without a password"
}

plain_tool() {
  grant
  install htop > /dev/null || fail "installing htop was refused: $(install htop 2>&1)"
  merged /usr/bin/htop
  [[ "$(listed "[p['plain'] for p in packages['packages'] if p['name'] == 'htop']")" == "[True]" ]] || fail "htop isn't noted as plain"
  [[ "$(listed "[p['commands'] for p in packages['packages'] if p['name'] == 'htop']")" == "[['htop']]" ]] || fail "htop's command isn't noted"
  pass "a plain tool installs without a password"
}

privileged_needs_an_administrator() {
  refused "aren't allowed" install at
  absent /usr/bin/at
  requested at && fail "at was asked for although it was refused"
  merged /usr/bin/htop
  pass "a package with a service and a setuid program isn't installed without an administrator"
}

administrator_installs() {
  grant change
  install at > /dev/null || fail "an administrator couldn't install at: $(install at 2>&1)"
  merged /usr/bin/at
  [[ "$(stat -c %a /usr/bin/at)" == 4755 ]] || fail "at lost its setuid bit"
  systemctl is-active --quiet atd.service || fail "atd didn't start"
  [[ "$(ls -Zd /usr/bin/at | cut -d' ' -f1)" == "$(matchpathcon -n /usr/bin/at)" ]] || fail "at is labelled $(ls -Zd /usr/bin/at)"
  pass "an administrator installs a package with a service and a setuid program"
}

plain_beside_privileged() {
  grant
  install figlet > /dev/null || fail "installing figlet beside at was refused: $(install figlet 2>&1)"
  merged /usr/bin/figlet
  merged /usr/bin/at
  remove figlet > /dev/null || fail "removing figlet was refused: $(remove figlet 2>&1)"
  absent /usr/bin/figlet
  pass "plain tools come and go beside a privileged package without a password"
}

privileged_removal_needs_an_administrator() {
  refused "aren't allowed" remove at
  merged /usr/bin/at
  requested at || fail "at left the list although removing it was refused"
  grant change
  remove at > /dev/null || fail "an administrator couldn't remove at: $(remove at 2>&1)"
  absent /usr/bin/at
  grant
  pass "taking away a privileged package needs an administrator"
}

made_by_scriptlets() {
  for name in luft-check-setuid luft-check-capable; do
    refused "aren't allowed" install "$name"
    absent "/usr/libexec/$name"
    requested "$name" && fail "$name was asked for although it was refused"
  done
  grant change
  install luft-check-setuid > /dev/null || fail "an administrator couldn't install luft-check-setuid: $(install luft-check-setuid 2>&1)"
  [[ "$(stat -c %a /usr/libexec/luft-check-setuid)" == 4755 ]] || fail "the scriptlet's setuid program isn't there"
  grant
  refused "aren't allowed" remove luft-check-setuid
  merged /usr/libexec/luft-check-setuid
  grant change
  remove luft-check-setuid > /dev/null || fail "an administrator couldn't remove luft-check-setuid: $(remove luft-check-setuid 2>&1)"
  absent /usr/libexec/luft-check-setuid
  grant
  pass "a setuid or capable program a scriptlet makes needs an administrator, coming and going"
}

watch_app() {
  runuser -u "$ACCOUNT" -- env XDG_DATA_DIRS=/usr/local/share:/usr/share:/run/luft-system-packages/share gjs -c '
    const { Gio, GioUnix, GLib } = imports.gi;
    const monitor = Gio.AppInfoMonitor.get();
    const say = () => {
      const app = GioUnix.DesktopAppInfo.new("luft-check-app.desktop");
      const listed = Gio.AppInfo.get_all().some(info => info.get_id() === "luft-check-app.desktop");
      printerr(app && listed ? "there" : "gone");
    };
    Gio.AppInfo.get_all();
    monitor.connect("changed", say);
    say();
    new GLib.MainLoop(null, false).run();
  ' 2> "$APP_WATCH" &
  WATCHER=$!
}

seen() {
  for _ in $(seq 40); do
    [[ "$(tail -n 1 "$APP_WATCH")" == "$1" ]] && return 0
    sleep 0.25
  done
  return 1
}

app_comes_and_goes() {
  watch_app
  seen gone || fail "the session's GIO didn't start: $(cat "$APP_WATCH")"
  grant change
  install luft-check-app > /dev/null || fail "installing luft-check-app was refused: $(install luft-check-app 2>&1)"
  seen there || fail "a running program doesn't see the new app: $(cat "$APP_WATCH")"
  remove luft-check-app > /dev/null || fail "removing luft-check-app was refused: $(remove luft-check-app 2>&1)"
  seen gone || fail "a running program still sees the removed app: $(cat "$APP_WATCH")"
  grant
  kill "$WATCHER"
  pass "an app a package brings turns up in running programs and leaves with it"
}

missing_package() {
  refused "no package called $MISSING" install "$MISSING"
  requested "$MISSING" && fail "$MISSING was asked for"
  merged /usr/bin/htop
  pass "a package that doesn't exist fails the install and changes nothing"
}

one_left_out() {
  printf '%s\n' bash "$MISSING" htop > "$REQUESTED"
  call Rebuild > /dev/null || fail "the build with packages that can't be in it failed: $(call Rebuild 2>&1)"
  merged /usr/bin/htop
  [[ "$(listed "sorted(packages['leftOut'])")" == "['bash', '$MISSING']" ]] || fail "what was left out reads $(listed "packages['leftOut']")"
  remove bash "$MISSING" > /dev/null || fail "taking away what was left out was refused: $(remove bash "$MISSING" 2>&1)"
  [[ "$(cat "$REQUESTED")" == htop ]] || fail "the list reads $(cat "$REQUESTED")"
  pass "packages that can't be built are left out without holding back the others"
}

updates() {
  as_person Update > /dev/null || fail "updating the system packages was refused: $(as_person Update 2>&1)"
  merged /usr/bin/htop
  pass "the person at the computer updates the system packages"
}

old_program_reads_on() {
  local fonts=/usr/share/figlet program before
  install figlet > /dev/null || fail "installing figlet was refused: $(install figlet 2>&1)"
  before="$(sha256sum < $fonts/standard.flf)"
  (cd $fonts && exec sleep infinity) &
  program=$!
  remove figlet > /dev/null || fail "removing figlet was refused: $(remove figlet 2>&1)"
  install tree > /dev/null || fail "installing tree was refused: $(install tree 2>&1)"
  absent $fonts/standard.flf
  echo 3 > /proc/sys/vm/drop_caches
  [[ "$(sha256sum < /proc/$program/cwd/standard.flf)" == "$before" ]] || fail "a program from an earlier build lost its files"
  kill "$program"
  remove tree > /dev/null || fail "removing tree was refused: $(remove tree 2>&1)"
  pass "a program from an earlier build keeps its files through two changes"
}

last_one_goes() {
  remove htop > /dev/null || fail "removing the last plain tool was refused: $(remove htop 2>&1)"
  absent /usr/bin/htop
  pass "the last plain tool goes without a password"
}

nm-online --quiet --timeout=300 || fail "the network didn't come up"
attach
defaults
plain_tool
privileged_needs_an_administrator
administrator_installs
plain_beside_privileged
privileged_removal_needs_an_administrator
made_by_scriptlets
app_comes_and_goes
missing_package
one_left_out
updates
old_program_reads_on
last_one_goes
rm -f "$RULE"
pass "everything"
systemctl poweroff --no-block
