#!/usr/bin/env bash
set -uo pipefail

files=/usr/share/organization-check
work=/run/organization-check
web=$work/web
served=$web/.well-known/luft/acme
public=/etc/luft/policy.d/90-organization.toml
private=/etc/luft/policy.d/91-organization-private.toml
joined=/var/lib/luft-organization/enrollment.toml
published=/run/luft/policy/policy.json

say() { echo "organization-check: $*" > /dev/console; }
fail() {
  say "FAIL $*"
  journalctl -b -k --no-pager -o cat -g 'avc: +denied' > /dev/console
  journalctl -b -u luft-organization -u luft-organization-update -u luft-organization-image -u NetworkManager-dispatcher --no-pager -o short-monotonic | tail -n 60 > /dev/console
  systemctl poweroff
  exit 1
}

eventually() {
  local label="$1"
  shift
  for _ in $(seq 150); do "$@" && return 0; sleep 0.2; done
  fail "$label"
}

as() {
  local user="$1"
  shift
  runuser -u "$user" -- "$@"
}

refused() {
  local expected="$1" answer
  shift
  if answer="$("$@" 2>&1)"; then
    say "answered: $answer"
    return 1
  fi
  grep -q "$expected" <<< "$answer" || { say "answered: $answer"; return 1; }
}

mode() { stat -c %a "$1"; }
serve() { install -D -m 644 "$files/$1.toml" "$served"; }
fetched() { systemctl reset-failed luft-organization-update.service && systemctl start luft-organization-update.service; }
said() { journalctl -b -u luft-organization-update -o cat | grep -q "$1"; }
updates() { journalctl -b -u luft-organization-update.service -o cat -g "policy is up to date" | wc -l; }
fetched_since() { [[ "$(updates)" != "$1" ]]; }
stick_plugged() { compgen -G '/dev/disk/by-id/usb-*STICK*' > /dev/null; }
policy_names() { grep -q "$1" "$published"; }
pinned() { luft org --json | python3 -c 'import json, sys; print(json.load(sys.stdin)["key"])'; }
last_said() { journalctl -b _SYSTEMD_UNIT=luft-organization-update.service -o cat -n 1 | grep -q "$1"; }

from_the_stick() {
  install -d -m 755 "$work"
  install -D -m 644 /dev/stdin /etc/luft/policy.d/10-organization-check.toml <<< $'[usb]\nprotection = "off"'
  eventually "USB protection lets the stick in once the policy turns it off" stick_plugged
  /usr/libexec/organization-check-sticks > "$work/found.toml" || fail "looking at the plugged-in sticks failed"
  cmp -s "$work/found.toml" "$files/first.toml" || fail "the enrollment file on the stick wasn't found"
  ! findmnt -n -S LABEL=ACME > /dev/null || fail "the stick stayed mounted after it was read"
  chmod 644 "$work/found.toml"
  refused "allowed" as mara luft org join "$work/found.toml" || fail "someone who isn't an administrator joined"
  as checker luft org join "$work/found.toml" > /dev/null || fail "joining with the stick's file failed"
  grep -q 'name = "Acme"' "$public" && grep -q 'lock-after = 60' "$public" || fail "the organization's policy wasn't written"
  [[ "$(mode "$public") $(mode "$private") $(mode "$joined")" == "644 600 600" ]] ||
    fail "the files have modes $(mode "$public") $(mode "$private") $(mode "$joined")"
  grep -q secret "$private" && ! grep -q secret "$public" || fail "the Wi-Fi password isn't kept to root"
  [[ "$(as mara luft policy)" == *'organization.name = "Acme"'* ]] || fail "luft policy doesn't show Acme's policy"
  [[ "$(as mara luft org)" == *Acme* ]] || fail "luft org doesn't say the computer belongs to Acme"
  eventually "locksmith applies the joined policy" policy_names '"Acme"'
  refused "already belongs to Acme" as checker luft org join "$files/other.toml" || fail "the computer joined a second organization"
  say "ok: joins Acme with the file on a USB stick, keeps its secrets to root and pins its key"
}

web_server() {
  cd "$work" || fail "no work folder"
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 1 -subj /CN=organization-check -keyout ca.key -out ca.pem 2> /dev/null
  openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj /CN=localhost -keyout key.pem -out request.csr 2> /dev/null
  printf 'subjectAltName=DNS:localhost\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n' > leaf.ext
  openssl x509 -req -in request.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -extfile leaf.ext -out cert.pem 2> /dev/null ||
    fail "the web server's certificate couldn't be made"
  install -m 644 ca.pem /etc/pki/ca-trust/source/anchors/organization-check.pem && update-ca-trust
  serve newer
  /usr/libexec/organization-check-serve "$web" cert.pem key.pem &
  eventually "the web server answers" curl -sf -o /dev/null https://localhost:8443/.well-known/luft/acme
}

newer_policy() {
  fetched || fail "fetching the newer policy failed"
  grep -q 'lock-after = 120' "$public" || fail "the newer policy wasn't taken"
  [[ -f "$private" ]] || fail "the newer policy lost its Wi-Fi network"
  eventually "locksmith applies the newer policy" policy_names '"lock-after":120'
  say "ok: fetches newer policy from the organization's web server"
}

refusing() {
  local name message
  while IFS=: read -r name message; do
    serve "$name"
    ! fetched || fail "the $name file was taken"
    said "$message" || fail "refusing the $name file didn't say: $message"
    grep -q 'lock-after = 120' "$public" || fail "the $name file changed the policy"
  done <<'CASES'
tampered:changed after its organization signed it
unsigned:signed by an organization
other:signed by Acme
first:already has a newer policy
CASES
  say "ok: refuses changed, unsigned, foreign and older files"
}

network_connects() {
  serve newer
  local before
  before="$(updates)"
  systemctl reset-failed luft-organization-update.service
  nmcli networking off && nmcli networking on || fail "NetworkManager didn't turn networking off and on"
  eventually "connecting to the network fetches the policy" fetched_since "$before"
  say "ok: connecting to a network fetches the policy"
}

leaving() {
  refused "another computer" as checker luft org leave "$files/release-other.toml" || fail "another computer's release let this one go"
  cp -a "$files/acme" "$work/acme"
  local computer
  computer="$(luft org --json | python3 -c 'import json, sys; print(json.load(sys.stdin)["computer"])')"
  luft org sign --release "$computer" --folder "$work/acme" > /dev/null || fail "the release for this computer couldn't be signed"
  chmod 644 "$work/acme/releases/$computer.toml"
  as checker luft org leave "$work/acme/releases/$computer.toml" > /dev/null || fail "leaving with this computer's release failed"
  [[ ! -e "$public" && ! -e "$private" && ! -e "$joined" ]] || fail "leaving left the organization's files"
  [[ "$(luft org)" == *"doesn't belong"* ]] || fail "luft org still names an organization"
  eventually "locksmith drops the organization's policy" sh -c "! grep -q '\"Acme\"' $published"
  as checker luft org join "$files/newer.toml" > /dev/null || fail "joining again after leaving failed"
  serve release-all
  fetched || fail "the release for every computer at the address wasn't taken"
  [[ ! -e "$public" && ! -e "$joined" ]] || fail "the release for every computer left the organization's files"
  say "ok: leaves only with a release for this computer or for all"
}

own_image() {
  install -D -m 644 "$files/newer.toml" /usr/share/luft/enrollment.toml
  systemctl start luft-organization-image.service || fail "the image's organization wasn't joined"
  grep -q 'lock-after = 120' "$public" || fail "joining the image's organization wrote no policy"
  say "ok: joins the organization an image carries without asking"
}

rotating() {
  local old
  old="$(pinned)"
  serve rotation
  fetched || fail "the rotation to a new key wasn't taken"
  eventually "taking the rotation says so" last_said "new key"
  grep -q 'lock-after = 180' "$public" || fail "the rotation's policy wasn't taken"
  [[ "$(pinned)" != "$old" ]] || fail "the computer still pins the old key"
  serve old-key
  ! fetched || fail "a newer file signed with the old key was taken after the rotation"
  eventually "refusing the old key says so" last_said "signed by Acme"
  serve foreign-rotation
  ! fetched || fail "a rotation signed by another organization's key was taken"
  eventually "refusing the foreign rotation says so" last_said "signed by Acme"
  grep -q 'lock-after = 180' "$public" || fail "a refused file changed the policy"
  serve new-key
  fetched || fail "newer policy signed with the new key wasn't taken"
  grep -q 'lock-after = 300' "$public" || fail "the new key's policy wasn't taken"
  serve rotation
  ! fetched || fail "the old rotation was taken again"
  eventually "refusing the old rotation says so" last_said "already has a newer policy"
  grep -q 'lock-after = 300' "$public" || fail "replaying the rotation changed the policy"
  say "ok: takes a rotation the pinned key signed, then refuses the old key, foreign rotations and replays"
}

from_the_stick
web_server
newer_policy
refusing
network_connects
leaving
own_image
rotating
say "PASS everything"
systemctl poweroff
