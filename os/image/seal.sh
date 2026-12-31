#!/usr/bin/env bash
set -euo pipefail

image="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=os/versions.env
source "$image/../versions.env"
kernel="${LUFT_IMAGE_NAME:-localhost/luft}-kernel:$FEDORA"

usage() {
  cat <<USAGE
Usage: os/image/seal.sh SYSTEM SEALED

Seals the image SYSTEM into SEALED: adds a startup image (kernel, initramfs and
command line in one file) that names SYSTEM's exact root file system, signed for
Secure Boot, with its TPM policy signed too, and checks that it names the
system bootc installs from SEALED. The kernel comes from
localhost/luft-kernel:$FEDORA (LUFT_IMAGE_NAME-kernel:$FEDORA), made by os/image/build.sh.
Signs with the keys named by LUFT_SECUREBOOT_KEY and LUFT_SECUREBOOT_CERT, a
second time with LUFT_SECUREBOOT_NEXT_KEY and LUFT_SECUREBOOT_NEXT_CERT when
those are set, and its TPM policy with the LUFT_PCR_KEY_<generation> of each
generation whose public half SYSTEM ships in /usr/lib/luft/pcr-keys. SEALED's
com.lantharos.startup-keys label names the Secure Boot certificates it used.
USAGE
}

case "${1:-}" in
  -h | --help) usage; exit 0 ;;
esac
(($# == 2)) || { usage >&2; exit 2; }
system="$1"
sealed="$2"
: "${LUFT_SECUREBOOT_KEY:?}" "${LUFT_SECUREBOOT_CERT:?}"
# shellcheck source=os/image/throwaway-keys.sh
source "$image/throwaway-keys.sh"
policy_keys="$(mktemp)"
trap 'rm -f "$policy_keys"' EXIT
while read -r _ key; do
  cat "$key"
done < <(pcr_keys) > "$policy_keys"

fingerprint() {
  openssl x509 -in "$1" -outform DER | sha256sum | cut -d' ' -f1
}

signed_by="$(fingerprint "$LUFT_SECUREBOOT_CERT")"
next_signer=()
if [[ -n "${LUFT_SECUREBOOT_NEXT_KEY:-}" ]]; then
  signed_by+=" $(fingerprint "$LUFT_SECUREBOOT_NEXT_CERT")"
  next_signer=(
    --secret "id=secureboot-next-key,src=$LUFT_SECUREBOOT_NEXT_KEY"
    --secret "id=secureboot-next-cert,src=$LUFT_SECUREBOOT_NEXT_CERT"
  )
fi

scratch_dir() {
  local need_kb=$((14 * 1024 * 1024))
  if [[ -n "${TMPDIR:-}" ]]; then
    echo "$TMPDIR"
  elif (($(df -Pk /tmp | awk 'NR==2 {print $4}') >= need_kb)); then
    echo /tmp
  else
    echo /var/tmp
  fi
}

installed_digest() (
  local work
  work="$(mktemp -d "$(scratch_dir)/luft-seal.XXXXXX")"
  trap 'podman unshare rm -rf "$work"' EXIT
  podman save --quiet --format oci-dir --output "$work/sealed" "$sealed"
  podman run --rm --security-opt label=disable --network none --volume "$work:/work" "$sealed" sh -c '
    bootc internals cfs --repo /work/repo init --insecure >/dev/null
    bootc internals cfs --repo /work/repo --insecure oci pull oci:/work/sealed sealed >/dev/null
    bootc internals cfs --repo /work/repo --insecure oci compute-id --bootable sealed
  '
)

named_digest() {
  podman run --rm --network none "$sealed" \
    sh -c 'grep -aom1 "composefs\.digest=[^ ]*" /boot/EFI/Linux/luft.efi' | sed 's/.*://'
}

echo "Sealing $system as $sealed" >&2
version="$(podman image inspect --format '{{index .Labels "org.opencontainers.image.version"}}' "$system")"
podman build --quiet --layers --file "$image/startup/Containerfile" \
  --annotation "org.opencontainers.image.version=$version" \
  --build-arg "IMAGE=$system" --build-arg "KERNEL=$kernel" \
  --build-arg "SIGNED_BY=$signed_by" --label "com.lantharos.startup-keys=$signed_by" \
  --secret "id=secureboot-key,src=$LUFT_SECUREBOOT_KEY" \
  --secret "id=secureboot-cert,src=$LUFT_SECUREBOOT_CERT" \
  "${next_signer[@]}" \
  --secret "id=pcr-keys,src=$policy_keys" \
  --tag "$sealed" "$image/startup" >/dev/null
installed="$(installed_digest)"
named="$(named_digest)"
[[ "$installed" == "$named" ]] || {
  echo "The startup image names $named, but bootc installs $sealed as $installed." >&2
  exit 1
}
