#!/usr/bin/env bash
set -euo pipefail

# Puts the pinned Adler, Kestrel, Kontur and Sabine beside the repository, where apps on Adler look for them.
# A checkout that's there already stays.
luft="$(cd "$(dirname "$0")/../.." && pwd)"
work="$luft/target/desktop-stack-src"
"$luft/desktop/stack/checkout.sh" "$work"
for name in adler kestrel kontur sabine; do
  [[ -e "$luft/../$name" ]] || ln -s "$work/$name" "$luft/../$name"
done
(cd "$luft/../kontur" && bun install --frozen-lockfile)
