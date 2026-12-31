#!/usr/bin/env bash

# Installs release builds without their debug information, which goes into $symbols by build ID.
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
