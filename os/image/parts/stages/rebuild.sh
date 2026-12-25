#!/usr/bin/env bash
set -euo pipefail

package="$1"
version="$2"
out="$3"
every="${4:-}"
patches="$(cd "$(dirname "$0")/../../patches/$package/patches" && pwd)"
top="/var/tmp/$package-rpm"
spec="$top/SPECS/$package.spec"
source "$(dirname "$0")/../../stages/koji.sh"

mkdir -p "$top"
dnf install -y --setopt=keepcache=True rpm-build createrepo_c
curl -fsSL --retry 5 --output "$top/$package-$version.src.rpm" \
  "$(koji_signed "$package" "${version%-*}" "${version##*-}" src)/$package-$version.src.rpm"
require_fedora_signature "$top/$package-$version.src.rpm"
rpm --define "_topdir $top" -i "$top/$package"-*.src.rpm
cp "$patches"/*.patch "$top/SOURCES/"
sed -i -e 's/^Release:\(\s*\)%{\?autorelease}\?$/Release:\1%{autorelease -e luft}/' \
  -e 's/^Release:\(\s*\)\([0-9.]*%{?dist}\)$/Release:\1\2.luft/' "$spec"
grep -q '^Release:.*\(-e \|\.\)luft' "$spec"
for patch in "$patches"/*.patch; do
  sed -i "/^Source0\?:/a Patch: ${patch##*/}" "$spec"
done
dnf builddep -y --setopt=keepcache=True "$spec"
env -u CARGO_TARGET_DIR CARGO_PROFILE_RELEASE_LTO=off GIT_AUTHOR_NAME=Luft GIT_AUTHOR_EMAIL=build@luft.computer \
  GIT_COMMITTER_NAME=Luft GIT_COMMITTER_EMAIL=build@luft.computer rpmbuild --define "_topdir $top" \
  --define "rustflags_codegen_units 16" --define "rustflags_debuginfo 0" --define "debug_package %{nil}" --without check -bb "$spec"
mkdir -p "$out"
if [[ "$every" == every ]]; then
  find "$top/RPMS" -name '*.rpm' -not -name '*-debug*' -exec cp -t "$out" {} +
  createrepo_c --quiet "$out"
else
  cp "$top/RPMS"/*/"$package"-[0-9]*.rpm "$out/"
fi
rm -rf "$top"
