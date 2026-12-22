#!/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${LUFT_VM:?Set LUFT_VM to the running migrated test guest}"
if [[ -f "$LUFT_VM/resumed.log" ]]; then
    grep -aqF 'Account imported' "$LUFT_VM/resumed.log"
fi
control() {
    python3 os/vm/control.py --vm "$LUFT_VM" "$@"
}
guest() {
    control shell --timeout 90 "bash /run/verify $1"
}
capture() {
    LUFT_SESSION_VM="$LUFT_VM" timeout 15 os/vm/homes/session/capture.sh "$LUFT_VM/$1.png"
}
control shell --timeout 30 'modprobe qemu_fw_cfg && install -m700 /sys/firmware/qemu_fw_cfg/by_name/opt/luft/verify/raw /run/verify'
if [[ ${1:-} == --updated ]]; then
    guest updated
    shift
else
    guest before
fi
capture greeter
control key ret
sleep 1
if [[ ${1:-} == --activate ]]; then
    shift
    guest activation
    capture activation
    control type 'letter advice cage absurd amount doctor acoustic avoid letter advice cage above'
    control key ret
    sleep 1
fi
capture password
guest trace
control type owner-password
control key ret
guest desktop
capture desktop
guest logout
if [[ ${1:-} == --storage ]]; then exit 0; fi
guest display
