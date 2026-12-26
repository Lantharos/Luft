#!/usr/bin/bash
set -euo pipefail

image=$RUNTIME_DIRECTORY
trust=/etc/pki/ca-trust
index=/etc/pki/tls/certs
hash_links=(-type l -regextype posix-extended -regex '.*/[0-9a-f]{8}\.[0-9]+')

unchanged() {
  mount --bind / "$image" &&
    [[ -s $image$trust/extracted/pem/tls-ca-bundle.pem ]] &&
    diff --recursive --no-dereference --brief "$image$trust/source" "$trust/source" >&2 &&
    diff --brief "$image$trust/ca-legacy.conf" "$trust/ca-legacy.conf" >&2
}

if ! unchanged; then
  exec update-ca-trust
fi

rm -rf "$trust/extracted.new"
cp --archive "$image$trust/extracted" "$trust/extracted.new"
mv --exchange --no-target-directory "$trust/extracted.new" "$trust/extracted"
rm -rf "$trust/extracted.new"
find "$index" "${hash_links[@]}" -delete
find "$image$index" "${hash_links[@]}" -exec cp --archive --target-directory="$index" {} +
