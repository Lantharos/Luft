#!/usr/bin/env bash
set -uo pipefail

LOADER_INFO=/sys/firmware/efi/efivars/LoaderInfo-4a67b082-0a4c-41cf-b6c7-440b29bb8c4f
SETTLE=15

report() { echo "installer-check: $*" > /dev/ttyS0; }
greeter() { pgrep -u greetd -x kestrel; }

loader="$(tail -c +5 "$LOADER_INFO" 2> /dev/null | tr -d '\0')"
[[ "$loader" == SushiBoot* ]] || { report "FAIL the installed system didn't start through SushiBoot: $loader"; exit 1; }
until shell="$(greeter)"; do sleep 1; done
sleep "$SETTLE"
[[ "$(greeter)" == "$shell" ]] || { report "FAIL the greeter restarted within $SETTLE seconds"; exit 1; }
[[ -d /sysroot/luft-accounts && ! -e /dev/mapper/luft-machine ]] || { report "FAIL encrypted storage is missing or open"; exit 1; }
report "STARTED through $loader into the greeter"
