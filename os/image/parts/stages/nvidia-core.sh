#!/usr/bin/env bash
set -euo pipefail

driver="$1"
out="$2"
patches="$(cd "$(dirname "$0")/../../patches/nvidia/patches" && pwd)"
url="https://github.com/NVIDIA/open-gpu-kernel-modules/archive/refs/tags/$driver.tar.gz"
top="$(mktemp -d /var/tmp/nvidia-core.XXXXXX)"
cores=(kernel-open/nvidia/nv-kernel.o_binary kernel-open/nvidia-modeset/nv-modeset-kernel.o_binary)

fail() {
  echo "$1" >&2
  exit 1
}

fetch() {
  curl -fsSL --retry 5 --output "$top/source.tar.gz" "$url" ||
    fail "The source of NVIDIA's driver $driver couldn't be downloaded from $url. If its tag isn't at https://github.com/NVIDIA/open-gpu-kernel-modules/tags yet, run the build again once it is."
  tar -xzf "$top/source.tar.gz" -C "$top" --strip-components=1
}

try_patch() {
  patch --directory="$top" --strip=1 --fuzz=0 --force --dry-run "$@" >/dev/null
}

apply() {
  local file="$1" name="${1##*/}"
  if try_patch --input="$file"; then
    patch --directory="$top" --strip=1 --fuzz=0 --force --no-backup-if-mismatch --input="$file"
  elif try_patch --reverse --input="$file"; then
    fail "NVIDIA's driver $driver already has the change in $name, so the patch can go. os/image/patches/nvidia/README.md says how."
  else
    fail "$name in os/image/patches/nvidia doesn't apply to NVIDIA's driver $driver. Update it, or remove it as the README there says if NVIDIA fixed the bug another way."
  fi
}

fetch
mkdir -p "$out/published" "$out/patched"
cp -r "$top/kernel-open" "$out/published/"
for file in "$patches"/*.patch; do
  apply "$file"
done
cp -r "$top/kernel-open" "$out/patched/"
make -C "$top" -j"$(nproc)" NV_BUILD_USER=build NV_BUILD_HOST=luft.computer "${cores[@]}"
for core in "${cores[@]}"; do
  cp -L "$top/$core" "$out/patched/$core"
done
rm -rf "$top"
