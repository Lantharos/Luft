#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
blob="$2"
expected="$3"
release="$CARGO_TARGET_DIR/release"

echo "$expected  $blob" | sha256sum -c -
"$luft/os/image/parts/stages/twemoji.sh" "$destdir" &
twemoji=$!
cargo build --quiet --release --locked --manifest-path "$luft/Cargo.toml" -p luft-cursors -p luft-sign-in-certificates
install -d "$destdir/usr/share/icons"
"$release/luft-cursors" "$destdir/usr/share/icons"
"$release/luft-fido-metadata" "$blob" "$luft/security/crates/sign-in/certificates/data/fido-root.pem" \
  "$destdir/usr/share/luft-sign-in/key-models"
wait "$twemoji"
