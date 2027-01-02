#!/usr/bin/env bash
set -euo pipefail

# bundle.sh FOLDER VERSION OUT: packs a store app on Adler as an AppImage of that version.
folder="$1"
version="$2"
out="$(realpath -m "$3")"

desktop/stack/siblings.sh
(cd "$(dirname "$folder")" && bun install --frozen-lockfile)
cargo install --locked --path ../adler/crates/adler-cli
sed -i "s/^version = \".*\"$/version = \"$version\"/" "$folder/App.toml"
cd "$folder"
adler bundle --target appimage --out "$out"
