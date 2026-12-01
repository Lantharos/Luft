#!/usr/bin/env bash
set -euo pipefail

# Makes the certificates the software key proves its model with: a maker whose root the
# key models list, an organization's own authority, a key that signs its own certificate and
# a model the key models list as compromised, with the key models for the first and last.
folder="$1"
rm -rf "$folder"
mkdir -p "$folder/models"
cd "$folder"

aaguid() {
  printf '4c554654-0000-4000-8000-0000000000%s' "$1"
}

extensions() {
  local hex
  hex="$(aaguid "$1" | tr -d - | sed 's/../:&/g')"
  printf '[authority]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n'
  printf '[key]\nbasicConstraints=critical,CA:FALSE\n1.3.6.1.4.1.45724.1.1.4=DER:04:10%s\n' "$hex"
}

authority() {
  openssl ecparam -name prime256v1 -genkey -noout -out "$1.key"
  openssl req -x509 -new -key "$1.key" -subj "/O=Luft check/CN=$2" -days 3650 \
    -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign -out "$1.pem"
}

key() {
  local name="$1" model="$2" signer="$3"
  extensions "$model" > "$name.cnf"
  openssl ecparam -name prime256v1 -genkey -noout -out "$name.key"
  openssl req -new -key "$name.key" -subj "/O=Luft check/OU=Authenticator Attestation/CN=$name" -out "$name.csr"
  if [[ "$signer" == self ]]; then
    openssl x509 -req -in "$name.csr" -key "$name.key" -days 3650 -extfile "$name.cnf" -extensions key -out "$name.pem"
  else
    openssl x509 -req -in "$name.csr" -CA "$signer.pem" -CAkey "$signer.key" -CAcreateserial -days 3650 \
      -extfile "$name.cnf" -extensions key -out "$name.pem"
  fi
  printf '{"aaguid": "%s", "key": "/usr/share/sign-in-check/attestation/%s.key", "chain": ["/usr/share/sign-in-check/attestation/%s.pem"]}\n' \
    "$(aaguid "$model" | tr -d -)" "$name" "$name" > "$name.json"
  rm "$name.csr" "$name.cnf"
}

listed() {
  printf '{"roots": ["%s"], "refused": %s, "refused-certificates": []}\n' \
    "$(openssl x509 -in maker-root.pem -outform DER | base64 -w0)" "$2" > "models/$(aaguid "$1").json"
}

authority maker-root "Key maker root"
authority organization-root "Organization key authority"
key maker 0a maker-root
key organization 0b organization-root
key self-made 0c self
key compromised 0d maker-root
listed 0a false
listed 0d true
rm -f ./*.srl maker-root.key organization-root.key
