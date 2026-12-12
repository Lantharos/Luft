#!/usr/bin/env bash
set -euo pipefail

pins="$(cd "$(dirname "$0")/../vgpu3d" && pwd)"
destdir="$1"
root=/workspace/driver
downloads=/var/tmp/vgpu3d
package="$destdir/usr/share/luft-machines/windows/graphics"
licenses="$destdir/usr/share/licenses/vgpu3d"

fetch() {
  local name="$1" url="$2" commit="$3" dir="$4"
  git init -q "$dir"
  git -C "$dir" fetch -q --depth 1 "$url" "$commit"
  git -C "$dir" -c advice.detachedHead=false checkout -q FETCH_HEAD
  [[ "$(git -C "$dir" rev-parse HEAD)" == "$commit" ]] || { echo "$name isn't at $commit" >&2; exit 1; }
  git -C "$dir" submodule update -q --init --recursive --depth 1
}

source_dir() {
  case "$1" in
    vgpu3d) echo "$root" ;;
    triton) echo "$root/upstream/triton/mesa" ;;
    mesa) echo "$root/mesa" ;;
    *) echo "$root/upstream/$1" ;;
  esac
}

download() {
  local name="$1" url="$2" sha256="$3"
  curl -fsSL --retry 3 -o "$downloads/$name.nupkg" "$url"
  echo "$sha256  $downloads/$name.nupkg" | sha256sum -c --quiet -
}

while read -r name url commit; do fetch "$name" "$url" "$commit" "$(source_dir "$name")"; done <"$pins/sources"
mkdir -p "$downloads"
while read -r name url sha256; do download "$name" "$url" "$sha256"; done <"$pins/packages"

export SOURCE_DATE_EPOCH="$(git -C "$root" log -1 --format=%ct)"
cd "$root"
patch -p1 -s <"$pins/luft.patch"
(cd upstream/triton/mesa && patch -p1 -s <"$root/patches/triton-mesa-vgpu-m1.patch")
(cd mesa && patch -p1 -s <"$root/patches/mesa-venus-windows-vgpu.patch")
(cd upstream/dxvk && patch -p1 -s <"$root/patches/dxvk-vgpu.patch")
(cd upstream/vkd3d-proton && patch -p1 -s <"$root/patches/vkd3d-proton-vgpu.patch")

mkdir -p toolchain/wdk toolchain/sdk
unzip -q "$downloads/wdk.nupkg" -d toolchain/wdk
unzip -q "$downloads/sdk.nupkg" -d toolchain/sdk
unzip -q -o "$downloads/sdk-x64.nupkg" -d toolchain/sdk
cp "$pins/cl.sh" toolchain/cl.sh
python3 -I build/casefix_overlay.py toolchain/casefix toolchain/wdk/c/Include/10.0.26100.0 toolchain/sdk/c/Include/10.0.26100.0 >/dev/null
unzip -q -n "$downloads/sdk.nupkg" 'c/Include/*' -d toolchain/wdk

export VGPU_RELEASE=1
bash build/build_kmd3d.sh release "$root/src/kmd3d"
for bits in 64 32; do
  bash build/build_triton_venus.sh "$bits"
  bash build/build_gl.sh "$bits"
  bash build/build_umd.sh "$bits"
done

vulkan=upstream/dxvk/include/vulkan/include
{
  echo "LIBRARY vulkan-1.dll"
  echo EXPORTS
  grep -ohE "VKAPI_CALL vk[A-Za-z0-9]+" "$vulkan/vulkan/vulkan_core.h" | sed 's/VKAPI_CALL //' | sort -u
} >out/vulkan-1.def
x86_64-w64-mingw32-dlltool -d out/vulkan-1.def -l out/libvulkan-1.dll.a
x86_64-w64-mingw32-gcc-posix -O2 -I"$vulkan" -o out/vgpuvram.exe src/umd/vgpuvram/vgpuvram.c out/libvulkan-1.dll.a

mkdir -p "$package" "$licenses"
install -m644 out/kmd3d/viogpu3d.sys src/kmd3d-inf/vgpu3d.inf src/kmd3d-inf/virtio_icd.json src/kmd3d-inf/virtio_icd32.json \
  out/triton-venus-rel/vulkan_virtio.dll out/triton-venus32-rel/vulkan_virtio32.dll \
  out/gl-win-rel/libgallium_wgl.dll out/gl-win32-rel/libgallium_wgl32.dll \
  out/umd3d/vgpu_d3d11.dll out/umd3d/vgpu_d3d11_32.dll out/umd3d/dxvk_d3d11.dll out/umd3d/dxvk_dxgi.dll \
  out/umd3d/dxvk32_d3d11.dll out/umd3d/dxvk32_dxgi.dll out/umd3d/vkd3d_d3d12core.dll out/umd3d/vkd3d32_d3d12core.dll \
  out/vgpuvram.exe "$package/"
install -m644 src/kmd3d/LICENSE "$licenses/virtio-win"
install -m644 mesa/docs/license.rst "$licenses/mesa"
install -m644 upstream/dxvk/LICENSE "$licenses/dxvk"
install -m644 upstream/vkd3d-proton/LICENSE "$licenses/vkd3d-proton"
install -m644 "$pins/sources" "$licenses/sources"
