#!/usr/bin/env bash
set -euo pipefail

work="$PWD/target/desktop-stack-src"
desktop/stack/checkout.sh "$work"
for name in adler kestrel; do
  [[ -e "../$name" ]] || ln -s "$work/$name" "../$name"
done

packages/ghostty/build.sh
bun install --frozen-lockfile
cd apps/native
bun install --frozen-lockfile
bun run check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
