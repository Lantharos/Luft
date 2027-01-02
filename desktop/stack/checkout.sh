#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../.." && pwd)"
work="$1"
# shellcheck source=desktop/versions.env
source "$luft/desktop/versions.env"

checkout() {
  local name="$1" revision="$2" folder="$work/${1,,}"
  git init -q "$folder"
  if ! git -C "$folder" cat-file -e "$revision^{commit}" 2>/dev/null; then
    git -C "$folder" fetch -q --depth=1 "https://github.com/Lantharos/$name.git" "$revision"
  fi
  git -C "$folder" checkout -q --detach --force "$revision"
}

checkout Kestrel "$KESTREL_REV"
checkout Adler "$ADLER_REV"
checkout Roof "$ROOF_REV"
checkout Sabine "$SABINE_REV"
checkout Kontur "$KONTUR_REV"
for name in luft "$(basename "$luft")"; do
  ln -sfn "$luft" "$work/$name"
done
