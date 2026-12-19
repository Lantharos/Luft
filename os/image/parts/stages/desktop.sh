#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
work="${LUFT_BUILD:-/var/tmp/luft-build}/desktop"

"$luft/desktop/install.sh" "$destdir" "$work/session"
bun "$luft/os/image/parts/components/install.ts" "$destdir" --part desktop
