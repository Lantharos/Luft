#!/bin/bash
set -euo pipefail
[[ -n "$KEY" ]] || { echo "::error::The signing key isn't set."; exit 1; }
keys="$(mktemp -d)"
trap 'rm -rf "$keys"' EXIT
printf %s "$KEY" | base64 -d > "$keys/seed"
[[ "$(stat -c %s "$keys/seed")" == 64 ]] || { echo "::error::The signing key isn't 64 bytes."; exit 1; }
{ printf '\x30\x2e\x02\x01\x00\x30\x05\x06\x03\x2b\x65\x70\x04\x22\x04\x20'; head -c 32 "$keys/seed"; } > "$keys/ed25519.der"
{ printf '\x30\x34\x02\x01\x00\x30\x0b\x06\x09\x60\x86\x48\x01\x65\x03\x04\x03\x12\x04\x22\x80\x20'; tail -c 32 "$keys/seed"; } > "$keys/ml-dsa-65.der"
for half in ed25519 ml-dsa-65; do
  openssl pkey -inform DER -in "$keys/$half.der" -pubout -outform DER -out "$keys/$half.pub"
done
base64 -d "$PUBLIC_KEY" > "$keys/expected"
{ tail -c 32 "$keys/ed25519.pub"; tail -c 1952 "$keys/ml-dsa-65.pub"; } | cmp -s - "$keys/expected" ||
  { echo "::error::The signing key isn't the one in $PUBLIC_KEY."; exit 1; }
for file in $FILES; do
  for half in ed25519 ml-dsa-65; do
    openssl pkeyutl -sign -rawin -keyform DER -inkey "$keys/$half.der" -in "$file" -out "$file.$half.sig"
    openssl pkeyutl -verify -rawin -pubin -keyform DER -inkey "$keys/$half.pub" -in "$file" -sigfile "$file.$half.sig" > /dev/null
  done
done
