#!/usr/bin/env bash
set -euo pipefail

stages="$(dirname "$0")/../../stages"
source "$stages/rpmfusion.sh"
source "$stages/koji.sh"
kernel="$(rpm -q kernel-core --qf '%{VERSION}-%{RELEASE}.%{ARCH}\n' | tail -1)"
extra="usr/lib/modules/$kernel/extra"

fail() {
  echo "$1" >&2
  exit 1
}

install_driver() {
  local driver="$1"
  shift
  dnf install -y "$@" ||
    fail "RPM Fusion's packages of NVIDIA's driver $driver couldn't be installed. It may have replaced them since the build was planned, or not have published all of them yet. Start the whole build again, not only this part of it, so it plans with the current version."
}

install_kernel_devel() {
  local version release arch koji
  dnf install -y "kernel-devel-$kernel" && return
  IFS=- read -r version release <<<"${kernel%.*}"
  arch="${kernel##*.}"
  koji="$(koji_signed kernel "$version" "$release" "$arch")"
  dnf install -y --setopt=localpkg_gpgcheck=1 "$koji/kernel-devel-$kernel.rpm" "$koji/kernel-devel-matched-$kernel.rpm"
}

built_modules() {
  find "$1" -name 'nvidia*.ko.xz' -printf '%P\n'
}

use_core() {
  local driver="$1" core="$2/kernel-open" archive source binary
  archive="/usr/share/nvidia-kmod-$driver/nvidia-kmod-$driver-$(uname -m).tar.xz"
  source="$(mktemp -d /var/tmp/nvidia-kmod.XXXXXX)"
  tar -xf "$archive" -C "$source"
  diff -rq --exclude='*.o_binary' --exclude=.gitignore "$core" "$source/kernel-open" ||
    fail "The kernel-open folder of NVIDIA's source for driver $driver isn't the one in RPM Fusion's package. If a patch in os/image/patches/nvidia changes it, move that change to src. Otherwise compare the files listed above in both, and don't ship this driver until it's clear which copy changed."
  while read -r binary; do
    cp "$core/$binary" "$source/kernel-open/$binary"
  done < <(find "$source/kernel-open" -name '*.o_binary' -printf '%P\n')
  tar -C "$source" --use-compress-program='xz -0 -T0' -cf "$archive" .
  rm -rf "$source"
}

require_core() {
  xz --decompress --stdout "/$extra/nvidia/$1.ko.xz" | grep --text --count '(build@luft.computer)' >/dev/null ||
    fail "$1 wasn't built from Luft's build of NVIDIA's source"
}

keep_unsigned_modules() {
  local out="$1" module modules
  mapfile -t modules < <(built_modules "/$extra")
  ((${#modules[@]})) || { cat /var/cache/akmods/nvidia/*.failed.log >&2; fail "akmods built no NVIDIA modules for $kernel"; }
  for module in "${modules[@]}"; do
    [[ -z "$(modinfo -F signer "/$extra/$module")" ]] || fail "$module is already signed, by a key the build made up"
    install -Dm644 "/$extra/$module" "$out/$module"
  done
}

keep_driver() {
  local out="$1" version name nevra repo driver=()
  version="$(rpm -q --qf '%{VERSION}' akmod-nvidia)"
  while read -r name nevra repo; do
    case "$name" in
      akmod-* | kmod-* | *-kmodsrc) continue ;;
    esac
    if [[ "$repo" == rpmfusion-nonfree* && "$nevra" == *:"$version"-* ]]; then
      driver+=("$nevra")
    fi
  done < <(dnf repoquery --installed --queryformat '%{name} %{full_nevra} %{from_repo}\n')
  mkdir -p "$out"
  cp /var/cache/akmods/nvidia/kmod-nvidia-"$kernel"-*.rpm "$out/"
  dnf download --destdir "$out" "${driver[@]}"
}

build() {
  local driver="$1" core="$2" out="$3"
  use_rpmfusion
  install_kernel_devel
  install_driver "$driver" "xorg-x11-drv-nvidia-kmodsrc-$driver"
  use_core "$driver" "$core"
  install_driver "$driver" "akmod-nvidia-$driver" xorg-x11-drv-nvidia-cuda-libs
  echo '%_with_kmod_nvidia_open 1' >/etc/rpm/macros.nvidia-kmod
  akmods --force --kernels "$kernel" --kmod nvidia
  keep_unsigned_modules "$out/modules"
  require_core nvidia
  require_core nvidia-modeset
  keep_driver "$out/rpms"
}

sign() {
  local key="$1" certificate="$2" unsigned="$3" out="$4/$extra" module expected signer
  expected="$(openssl x509 -in "$certificate" -noout -subject -nameopt multiline | sed -n 's/^ *commonName *= *//p')"
  while read -r module; do
    install -Dm644 "$unsigned/$module" "$out/$module"
    xz --decompress "$out/$module"
    "/usr/src/kernels/$kernel/scripts/sign-file" sha256 "$key" "$certificate" "$out/${module%.xz}"
    xz --check=crc32 --lzma2=dict=1MiB "$out/${module%.xz}"
    signer="$(modinfo -F signer "$out/$module")"
    [[ "$signer" == "$expected" ]] || fail "$module is signed by '$signer', not '$expected'"
  done < <(built_modules "$unsigned")
}

case "$1" in
  build) build "${@:2}" ;;
  kernel-devel) install_kernel_devel ;;
  sign) sign "${@:2}" ;;
esac
