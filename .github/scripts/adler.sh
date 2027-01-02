#!/usr/bin/env bash
set -euo pipefail

# adler.sh native|store: checks the apps on Adler in apps/native, which come with Luft, or in apps/store.
workspace="$1"
desktop/stack/siblings.sh

if [[ "$workspace" == native ]]; then
  packages/ghostty/build.sh
  bun install --frozen-lockfile
  (cd packages/symbols && bun run check)
  apps=(barometer disks draft keyboards magpie rover schelf settings setup terminal)
else
  apps=(terrarium)
fi

cd "apps/$workspace"
bun install --frozen-lockfile
bun run check
cargo build --locked --bins
for app in "${apps[@]}"; do
  ADLER_BINDINGS=check "target/debug/$app"
done
if [[ "$workspace" == native ]]; then
  ADLER_BINDINGS=check target/debug/rover --chooser <<< \
    '[{"mode":"open","title":"","acceptLabel":"","directory":false,"multiple":false,"files":[],"filters":[]},""]'
fi
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
