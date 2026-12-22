#!/usr/bin/bash
set -euo pipefail
work=${LUFT_SESSION_VM:-"${XDG_CACHE_HOME:-$HOME/.cache}/luft/vm/luft-login-vm"}
: "${1:?Give a PNG file name}"
exec 4>"$work/display.lock"
flock 4
echo capture >"$work/display.in"
exec 3<"$work/display.out"
read -r -t 10 size <&3
[[ $size =~ ^[0-9]{1,8}$ ]] && ((size > 0)) || exit 1
dd bs="$size" count=1 iflag=fullblock status=none <&3 >"$1"
