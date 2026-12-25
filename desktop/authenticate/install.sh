#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
destdir="$1"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# shellcheck disable=SC2046
cc -O2 -Wall -Wextra \
  $(pkg-config --cflags json-glib-1.0) \
  "$here/main.c" "$here/protocol.c" \
  $(pkg-config --libs json-glib-1.0) -lpam \
  -o "$work/luft-authenticate"
install -Dm755 "$work/luft-authenticate" "$destdir/usr/libexec/luft-authenticate"

cc -O2 -shared -fPIC -Wall -Wextra \
  '-DLUFT_AUTHENTICATE="/usr/libexec/luft-authenticate"' \
  "$here/pam_luft_authenticate.c" \
  -lpam -o "$work/pam_luft_authenticate.so"
install -Dm755 "$work/pam_luft_authenticate.so" "$destdir/usr/lib64/security/pam_luft_authenticate.so"
