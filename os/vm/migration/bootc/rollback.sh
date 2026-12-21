#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${LUFT_VM:?Set LUFT_VM to a stopped migrated test guest}"
: "${LUFT_VM_UPDATE_ARCHIVE:?Set LUFT_VM_UPDATE_ARCHIVE to a different sealed test image archive}"
here=os/vm/migration/bootc
control() {
    python3 os/vm/control.py --vm "$LUFT_VM" "$@"
}
guest() {
    control shell --timeout 300 "$1"
}
start() {
    "$here/start.sh" &
    vm=$!
    trap 'control quit || true; wait "$vm" || true' EXIT
    guest 'timeout 90 systemctl is-system-running --wait >/dev/null || systemctl is-active --quiet greetd'
    guest 'mokutil --sb-state | grep -F "SecureBoot enabled" && test -d /sysroot/luft-accounts'
}
stop() {
    guest 'systemd-run --on-active=1 systemctl poweroff'
    wait "$vm"
    trap - EXIT
    cp "$LUFT_VM/serial.log" "$LUFT_VM/$1.log"
}
deployment() {
    guest 'bootc status --format=json | jq -er .status.booted.composefs.verity'
}
start
original=$(deployment)
"$here/check.sh" "$@" --storage
guest 'test "$(cat /sys/class/block/vdb/ro)" = 1 && test "$(findmnt -nro FSTYPE --mountpoint /var/tmp)" = tmpfs && mount -o remount,size=5G /var/tmp && bootc switch --transport oci-archive /dev/vdb'
stop original
start
updated=$(deployment)
[[ "$updated" != "$original" ]]
"$here/check.sh" --updated --storage
guest 'bootc rollback'
stop updated
start
[[ $(deployment) == "$original" ]]
"$here/check.sh" --storage
stop restored
echo "Encrypted sign-in verified before update, after update and after rollback"
