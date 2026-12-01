#!/usr/bin/env bash
set -euo pipefail

commit="$1"
destdir="$2"
work=/var/tmp/zypak

git init --quiet "$work"
git -C "$work" fetch --quiet --depth 1 https://github.com/refi64/zypak "$commit"
git -C "$work" checkout --quiet FETCH_HEAD
git -C "$work" submodule update --quiet --init --recursive --depth 1
make -C "$work" -j"$(nproc)"
install -d "$destdir/usr/lib/zypak"
install -m 755 "$work/build/zypak-helper" "$work/build/zypak-sandbox" "$destdir/usr/lib/zypak/"
install -m 644 "$work"/build/libzypak-preload-*.so "$destdir/usr/lib/zypak/"
rm -rf "$work"
