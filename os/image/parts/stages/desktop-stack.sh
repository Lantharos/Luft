#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
work="${LUFT_BUILD:-/var/tmp/luft-build}/desktop-stack"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$work/cargo}"

stage_programs() {
  local folder="$1" name binary build_id debug
  shift
  for name; do
    binary="$CARGO_TARGET_DIR/release/$name"
    build_id=$(LC_ALL=C readelf -n "$binary" | awk '/Build ID:/ {print $3}')
    [[ "$build_id" =~ ^[0-9a-f]{4,}$ ]]
    debug="$symbols/.build-id/${build_id:0:2}/${build_id:2}.debug"
    mkdir -p "${debug%/*}"
    objcopy --only-keep-debug "$binary" "$debug"
    install -Dm755 --strip "$binary" "$destdir/$folder/$name"
  done
}

symbols="$2"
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
