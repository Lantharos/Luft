#!/usr/bin/env bash
set -uo pipefail

BUS=(com.lantharos.Installer1 /com/lantharos/Installer1 com.lantharos.Installer1)
TARGET=/run/luft-check/target
STORE=/run/luft/store
MIRROR=/etc/containers/registries.conf.d/50-luft-newest-check.conf
EXPECTED=$STORE/expected
INSTALL_TIMEOUT=1800
MB=$((1 << 20))

report() { echo "installer-newest: $*" > /dev/ttyS0; }
fail() {
  report "FAIL $*"
  journalctl -b -u installer --no-pager -n 40 > /dev/ttyS0
  exit 1
}
pass() { report "PASS $*"; }
call() { busctl --json=short call "${BUS[@]}" "$@"; }
property() { busctl --json=short get-property "${BUS[@]}" "$1" | jq -r .data; }

wait_for_install() {
  local deadline=$((SECONDS + INSTALL_TIMEOUT))
  while ((SECONDS < deadline)); do
    case "$(property Stage)" in
      finished) return 0 ;;
      failed) fail "installing failed: $(property Error)" ;;
    esac
    sleep 1
  done
  fail "installing took longer than $INSTALL_TIMEOUT seconds"
}

follow() {
  printf '[[registry]]\nprefix = "ghcr.io/lantharos/luft"\nlocation = "%s"\ninsecure = true\n' "$1" > "$MIRROR"
}

received() { cat "/sys/class/net/$(ip route show default | awk '{print $5; exit}')/statistics/rx_bytes"; }
read_from_stick() { echo $(($(awk '{print $3}' "/sys/block/$(basename "$(readlink -f /dev/disk/by-label/luft-stick)")/stat") * 512)); }

install_onto() {
  local device=$1 survey drive
  systemctl stop installer
  survey="$(call Survey | jq -r '.data[0]')" || fail "the survey failed"
  drive="$(jq -r --arg device "$device" '.drives[] | select(.device == $device) | .block' <<< "$survey")"
  [[ -n "$drive" ]] || fail "the survey doesn't offer $device"
  call Configure s '{"locale":"en_US.UTF-8","keyboard":{"layout":"us","variant":""},"timezone":"UTC","hostname":"ada-laptop"}' > /dev/null ||
    fail "the regional settings weren't taken"
  call Install s "{\"target\":{\"kind\":\"whole\",\"drive\":\"$drive\"},\"variant\":\"default\",\"encryption\":{\"recoveryKey\":\"legal winner thank year wave sausage worth useful legal winner thank yellow\"}}" > /dev/null ||
    fail "installing onto $device didn't start"
  call CreateAccount sss ada "Ada Lovelace" "correct horse" > /dev/null || fail "the account wasn't taken"
  wait_for_install
}

installed_digest() {
  local device=$1 digest
  mkdir -p "$TARGET" && mount "${device}2" "$TARGET" || fail "the new system on $device doesn't mount"
  digest="$(sed -n 's/^manifest_digest = //p' "$TARGET"/state/deploy/*/*.origin)"
  umount "$TARGET"
  echo "$digest"
}

decision() {
  journalctl -b -u installer --no-pager -o cat --since "@$1" | grep -m1 '^Installing ' || echo "no decision logged"
}

scenario() {
  local name=$1 device=$2 wanted=$3 started network stick seconds digest
  sync && echo 3 > /proc/sys/vm/drop_caches
  network=$(received) stick=$(read_from_stick) started=$EPOCHSECONDS
  install_onto "$device"
  seconds=$((EPOCHSECONDS - started))
  network=$((($(received) - network) / MB)) stick=$((($(read_from_stick) - stick) / MB))
  digest="$(installed_digest "$device")"
  [[ "$digest" == "$(sed -n "s/^$wanted=//p" "$EXPECTED")" ]] ||
    fail "$name: $device has $digest instead of the $wanted image ($(decision "$started"))"
  pass "$name: $device has the $wanted image after ${seconds}s, $network MB from the network and $stick MB from the stick: $(decision "$started")"
}

network_online() {
  nmcli networking on
  for _ in $(seq 60); do
    ip route show default | grep -q . && return
    sleep 1
  done
  fail "the network didn't come back"
}

network_online
follow "$(sed -n 's/^good=//p' "$EXPECTED")"
scenario "online" /dev/vdc newer
follow "$(sed -n 's/^forged=//p' "$EXPECTED")"
scenario "signed with another key" /dev/vdd older
follow "$(sed -n 's/^dropping=//p' "$EXPECTED")"
scenario "network gone mid-install" /dev/vde older
nmcli networking off
scenario "offline" /dev/vdf older
report DONE
