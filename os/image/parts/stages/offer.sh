#!/usr/bin/env bash
set -euo pipefail

package="$1"
packages="$2"
stage="$3"
key="/usr/share/pki/rpm-gpg/RPM-GPG-KEY-luft-$package"

dnf install -y --setopt=keepcache=True rpm-sign gnupg2 createrepo_c
GNUPGHOME="$(mktemp -d)"
export GNUPGHOME
trap 'rm -rf "$GNUPGHOME"' EXIT
gpg --batch --quiet --passphrase '' --quick-gen-key "Luft $package" ed25519 sign never
rpmsign --quiet --define "_gpg_name Luft $package" --addsign "$packages"/*.rpm
createrepo_c --quiet "$packages"
version="$(sha256sum "$packages/repodata/repomd.xml" | cut -c1-32)"

mkdir -p "$stage/usr/share/dnf5/repos.d" "$stage${key%/*}"
gpg --armor --export "Luft $package" >"$stage$key"
cat >"$stage/usr/share/dnf5/repos.d/luft-$package.repo" <<EOF
[luft-$package]
name=Luft - $package
baseurl=https://get.luft.computer/packages/$package/$version
priority=1
gpgcheck=1
gpgkey=file://$key
metadata_expire=never
skip_if_unavailable=1
EOF
