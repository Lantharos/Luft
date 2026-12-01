#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
blob="$2"
expected="$3"

echo "$expected  $blob" | sha256sum -c -
cargo run --quiet --release --locked --manifest-path "$luft/Cargo.toml" -p luft-sign-in-certificates -- \
  "$blob" "$luft/security/crates/sign-in/certificates/data/fido-root.pem" "$destdir/usr/share/luft-sign-in/key-models"
