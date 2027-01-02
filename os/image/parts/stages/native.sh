#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
symbols="$2"
work="${LUFT_BUILD:-/var/tmp/luft-build}/desktop-stack"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$work/cargo}"
# shellcheck source=os/image/parts/stages/programs.sh
source "$luft/os/image/parts/stages/programs.sh"

"$luft/desktop/stack/checkout.sh" "$work"
ln -sfn "$work/adler" "$work/kestrel" "$work/kontur" "$work/sabine" "$(dirname "$luft")"
"$luft/os/image/parts/stages/packages.sh" "$luft"
"$luft/os/image/parts/stages/packages.sh" "$luft/apps/native"
"$luft/os/image/parts/stages/packages.sh" "$work/kontur"
mkdir -p "$work/ghostty"
ln -sfn "$work/ghostty" "$luft/packages/ghostty/out"
"$luft/packages/ghostty/build.sh"
(
  cd "$luft/apps/native"
  cargo build --release --locked --bin luft-apps
)
apps="$destdir/usr/lib/luft/apps"
stage_programs "usr/lib/luft/apps" luft-apps
for app in settings rover schelf terminal barometer disks draft keyboards magpie setup; do
  mkdir "$apps/com.lantharos.$app"
  ln "$apps/luft-apps" "$apps/com.lantharos.$app/$app"
done
rm "$apps/luft-apps"
bun "$luft/os/image/parts/components/install.ts" "$destdir" --part native
