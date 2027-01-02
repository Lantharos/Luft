#!/usr/bin/env bash
set -euo pipefail

work="$PWD/target/desktop-stack-src"
desktop/stack/checkout.sh "$work"
for name in adler kestrel kontur sabine; do
  [[ -e "../$name" ]] || ln -s "$work/$name" "../$name"
done

packages/ghostty/build.sh
bun install --frozen-lockfile
(cd ../kontur && bun install --frozen-lockfile)
(cd packages/symbols && bun run check)
cd apps/native
bun install --frozen-lockfile
bun run check
ADLER_BINDINGS=check cargo run --locked --bin setup
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
