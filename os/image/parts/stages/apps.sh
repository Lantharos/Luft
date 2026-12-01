#!/usr/bin/env bash
set -euo pipefail

src="$(cd "$(dirname "$0")/../../../.." && pwd)"
stage="$1"
out="$2"
shift 2
lanes=3

build_app() {
  local name="${1%%=*}" folder="${1#*=}"
  sabine install --bundle --system-wide --root "$stage/$name" "$src/$folder"
  bun "$src/os/image/parts/components/install.ts" "$stage/$name" --part "app-$name"
  "$src/os/image/parts/stages/needed.sh" "$stage/$name" "$out/$name"
}

build_lane() {
  local lane="$1" app
  shift
  if ((lane > 0)); then
    rm -rf "$CARGO_TARGET_DIR-$lane"
    cp -a --reflink=auto "$CARGO_TARGET_DIR" "$CARGO_TARGET_DIR-$lane"
    export CARGO_TARGET_DIR="$CARGO_TARGET_DIR-$lane"
  fi
  for app; do
    build_app "$app" 2>&1 | sed -u "s|^|[${app%%=*}] |"
  done
}

build_app "$1"
shift
pids=()
for ((lane = 0; lane < lanes && lane < $#; lane++)); do
  apps=()
  for ((next = lane + 1; next <= $#; next += lanes)); do
    apps+=("${!next}")
  done
  build_lane "$lane" "${apps[@]}" &
  pids+=($!)
done
for pid in "${pids[@]}"; do
  wait "$pid"
done
rm -rf "$CARGO_TARGET_DIR"-*
