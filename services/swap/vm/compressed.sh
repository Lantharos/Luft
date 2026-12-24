#!/usr/bin/env bash
set -uo pipefail

where="$1"
report() { echo "luft-swap-check: $*" > /dev/ttyS0; }
fail() {
  report "FAIL $*"
  journalctl -b -u luft-swap-prepare.service -u luft-swap.service -o cat --no-pager | tail -5 > /dev/ttyS0
  systemctl poweroff --no-block
  exit 1
}

for _ in $(seq 60); do
  [[ -n "$(swapon --noheadings)" ]] && break
  sleep 1
done
swaps="$(swapon --noheadings --raw --show=NAME,SIZE)"
[[ "$swaps" =~ ^/dev/zram0\  && "$(wc -l <<<"$swaps")" == 1 ]] ||
  fail "$where doesn't swap to compressed memory alone: ${swaps:-nothing}"
grep -q '\[zstd\]' /sys/block/zram0/comp_algorithm || fail "zram doesn't compress with zstd: $(</sys/block/zram0/comp_algorithm)"
expected=$(( $(awk '/^MemTotal:/ {print $2}' /proc/meminfo) * 1024 ))
((expected > 8 << 30)) && expected=$((8 << 30))
size="$(</sys/block/zram0/disksize)"
((size == expected / 4096 * 4096)) || fail "zram holds $size bytes, not as much as memory up to 8 GB ($expected)"
[[ "$(</sys/module/zswap/parameters/enabled)" == N ]] || fail "zswap is on in front of zram"
[[ "$(</proc/sys/vm/swappiness)" == 180 && "$(</proc/sys/vm/page-cluster)" == 0 ]] ||
  fail "swappiness and page-cluster aren't set for compressed memory"
denied="$(journalctl -b -o cat | grep 'avc:  denied' | grep -E 'luft-swap|swapfile_t|unconfined_service_t|fixed_disk_device_t')"
[[ -z "$denied" ]] || fail "SELinux denied something: $denied"
[[ ! -e /var/swap ]] || fail "$where made swap files on the drive"
report "PASS $where swaps to compressed memory: $swaps"
systemctl poweroff --no-block
