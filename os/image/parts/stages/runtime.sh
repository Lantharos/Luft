#!/usr/bin/env bash
set -euo pipefail

destdir="$1"
languages=(en-US en-GB ca cs da de et es fr hr it lv lt hu nl nb pl pt-BR pt-PT ro sk sl fi sv tr el bg ru sr uk)
shared_assets=(icudtl.dat resources.pak chrome_100_percent.pak chrome_200_percent.pak)

keep_languages() {
  local pak language
  for pak in "$1"/*.pak; do
    language="$(basename "$pak" .pak)"
    [[ " ${languages[*]} " == *" ${language%%_*} "* ]] || rm "$pak"
  done
  for language in "${languages[@]}"; do
    [[ -f "$1/$language.pak" ]] || { echo "CEF has no $language.pak" >&2; exit 1; }
  done
}

share_resources() {
  local runtime="$1" asset
  for asset in "${shared_assets[@]}"; do
    ln -f "$runtime/Resources/$asset" "$runtime/Release/$asset"
  done
  rm -rf "$runtime/Release/locales"
  cp -al "$runtime/Resources/locales" "$runtime/Release/locales"
}

put_cli_on_path() {
  local cli="$destdir/usr/lib/sabine/bin/current/sabine"
  install -DZ -m 755 "$cli" "$destdir/usr/bin/sabine"
  ln -f "$destdir/usr/bin/sabine" "$cli"
}

for runtime in "$destdir"/usr/lib/sabine/runtimes/cef/*/; do
  strip --strip-unneeded "$runtime"/Release/*.so*
  keep_languages "$runtime/Resources/locales"
  share_resources "${runtime%/}"
done
put_cli_on_path

units="$destdir/usr/lib/systemd/user"
mkdir -p "$units/graphical-session.target.wants"
mv "$units/default.target.wants/sabine.service" "$units/graphical-session.target.wants/"
