#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source "$here/../../stages/koji.sh"
release="$1"
version="${release%-*}"
dest="$2"
work=/var/tmp/rclone

mkdir -p "$work/src" "$dest/usr/libexec" "$dest/usr/share/licenses"
url="$(koji_signed rclone "$version" "${release##*-}" src)"
curl -fsSL --retry 5 -o "$work/rclone.src.rpm" "$url/rclone-$release.src.rpm"
require_fedora_signature "$work/rclone.src.rpm"
rpm --define "_topdir $work" -i "$work/rclone.src.rpm"
cd "$work/src"
tar -xzf "$work/SOURCES/rclone-$version.tar.gz" --strip-components=1
tar -xjf "$work/SOURCES/rclone-$version-vendor.tar.bz2"
GOTOOLCHAIN=local GOPROXY=off go build -mod=vendor -trimpath -buildmode=pie -tags noselfupdate \
  -ldflags "-s -w -X github.com/rclone/rclone/fs.Version=v$version" \
  -o "$dest/usr/libexec/luft-rclone" "$here/main.go"
cp -a /usr/share/licenses/rclone "$dest/usr/share/licenses/luft-rclone"
