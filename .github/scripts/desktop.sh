#!/usr/bin/env bash
set -euo pipefail

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target/desktop-stack}"
# shellcheck source=desktop/versions.env
source desktop/versions.env
desktop/stack/checkout.sh "$work"

identity() {
  cargo metadata --format-version 1 --locked --filter-platform x86_64-unknown-linux-gnu | bun -e '
    const packages = (await Bun.stdin.json()).packages.filter(p => p.name === "luft-identity");
    if (packages.length !== 1 || packages[0].source !== "git+https://github.com/Lantharos/Luft#" + process.argv[1])
      throw new Error("Expected luft-identity at " + process.argv[1] + " in " + process.cwd());
    console.log(packages[0].manifest_path);
  ' "$IDENTITY_REV"
}

cd "$work/kestrel"
manifest=$(identity)
cargo test --locked --manifest-path "$manifest" -p luft-identity
cargo test --workspace --locked

cd "$work/roof"
identity
bun install --frozen-lockfile
bun run check
cargo test --workspace --locked
