#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

# unpack.sh FOLDER INTO: unpacks each app's archive or AppImage in FOLDER into a folder of its own.
folder="$1"
into="$2"

for file in "$folder"/*.tar.* "$folder"/*.AppImage; do
  app="$into/${file##*/}"
  mkdir -p "$app"
  if [[ "$file" == *.AppImage ]]; then
    (cd "$app" && "$file" --appimage-extract >/dev/null)
  else
    tar --extract --file "$file" --directory "$app"
  fi
done
