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
(
  cd "$work/kestrel"
  cargo build --workspace --release --locked
  stage_programs usr/bin kestrel
  stage_programs usr/libexec kestrel-screencast
)
(
  cd "$work/roof"
  "$luft/os/image/parts/stages/packages.sh" .
  cargo build --workspace --release --locked
  stage_programs usr/libexec/roof roof parts wallpaper roof-live guard notices daylight screencast tandem
  tools/link.sh "$destdir/usr/libexec/roof"
  rm "$destdir/usr/libexec/roof/parts"
  ln -s ../libexec/roof/roof "$destdir/usr/bin/roof"
)
