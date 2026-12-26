#!/usr/bin/env bash
set -euo pipefail

work="$PWD/target/desktop-stack-src"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target/desktop-stack}"
desktop/stack/checkout.sh "$work"

for name in kestrel roof; do
  cargo metadata --format-version 1 --locked --manifest-path "$work/$name/Cargo.toml" >/dev/null || {
    echo "The Cargo.lock of $name doesn't fit Luft's crates any more. See https://docs.luft.computer/inside/testing-vms/#desktop-integration." >&2
    exit 1
  }
done

cd "$work/kestrel"
cargo test --workspace --locked

cd "$work/roof"
bun install --frozen-lockfile
bun run check
cargo test --workspace --locked
