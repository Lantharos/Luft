#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

applications="$1"
store=/usr/share/luft/preinstall/store
browser_types=(x-scheme-handler/http x-scheme-handler/https text/html application/xhtml+xml)

types_of() {
  sed -n 's/^MimeType=//p' | tr ';' '\n' | sed "/^$/d; s/$/=$1;/"
}

claimed_types() {
  local unpacked
  unpacked="$(mktemp -d)"
  "$(dirname "$0")/unpack.sh" "$store" "$unpacked"
  for folder in "$applications" "$unpacked"; do
    find "$folder" -path '*/applications/com.lantharos.*.desktop' -type f | LC_ALL=C sort
  done | while read -r entry; do
    types_of "${entry##*/}" <"$entry"
  done
  rm -r "$unpacked"
  printf '%s=net.imput.helium.desktop;\n' "${browser_types[@]}"
}

{
  echo '[Default Applications]'
  claimed_types | awk -F= '{apps[$1] = apps[$1] $2} END {for (kind in apps) print kind "=" apps[kind]}' | LC_ALL=C sort -t= -k1,1
} >"$applications/luft-mimeapps.list"
