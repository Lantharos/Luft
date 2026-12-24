#!/usr/bin/env bash
set -euo pipefail

BUS=(com.lantharos.Installer1 /com/lantharos/Installer1 com.lantharos.Installer1)
TARGET=/dev/vdb
INSTALL_TIMEOUT=1500
{ read -r user; read -r password; } </run/luft-source/account

report() { echo "luft-machine-install: $*"; }
fail() {
  report "FAIL $*"
  journalctl -b -u installer --no-pager -n 60
  exit 1
}
call() { busctl --json=short call "${BUS[@]}" "$@"; }
property() { busctl --json=short get-property "${BUS[@]}" "$1" | jq -r .data; }

install_luft() {
  local survey drive deadline=$((SECONDS + INSTALL_TIMEOUT)) stage
  survey="$(call Survey | jq -r '.data[0]')" || fail "the installer didn't survey the drives"
  drive="$(jq -r --arg device "$TARGET" '.drives[] | select(.device == $device) | .block' <<<"$survey")"
  [[ -n "$drive" ]] || fail "the installer doesn't offer $TARGET"
  call Configure s '{"locale":"en_US.UTF-8","keyboard":{"layout":"us","variant":""},"timezone":"UTC","hostname":"luft-machine"}' >/dev/null
  call Install s "{\"target\":{\"kind\":\"whole\",\"drive\":\"$drive\"},\"variant\":\"default\"}" >/dev/null ||
    fail "installing didn't start"
  call CreateAccount ssss "$user" "Luft" "$password" '' >/dev/null || fail "the account wasn't taken"
  while ((SECONDS < deadline)); do
    stage="$(property Stage)"
    case "$stage" in
      finished) report "installed"; return ;;
      failed) fail "installing failed: $(property Error)" ;;
    esac
    sleep 2
  done
  fail "installing took longer than $INSTALL_TIMEOUT seconds"
}

finish_setup() {
  local root
  mkdir -p /run/target
  mount "$(lsblk --list --noheadings --paths --output PATH,PARTTYPE "$TARGET" |
    awk '$2 == "4f68bce3-e8cd-4db1-96e7-fbcaf984b709" { print $1 }')" /run/target
  rm -f /run/target/state/os/default/var/lib/installer/first-boot
  umount /run/target
  report "setup is finished"
}

install_luft
finish_setup
report DONE
