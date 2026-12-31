#!/bin/sh
# Builds libghostty-vt, the terminal inside Terminal, as a static library that keeps its insides to itself.
# V8 brings its own copy of simdutf, so linking both as they come fails.
set -eu

here=$(dirname "$(readlink -f "$0")")
out=$here/out
version=1.1.0
version_sha=e6bc7f1299b57c74c61fbf8d8a05cc102974d0a848731dae568bb7a362eee570
zig=0.17.1
zig_sha=3581863e3cbcfd0fce0efc682ce7e9e93da96668a977791d356a26d2a7e9b17a

stamp="$version $zig $(sha256sum "$0" | cut -d' ' -f1)"
[ "$(cat "$out/stamp" 2>/dev/null)" = "$stamp" ] && exit 0

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fetch() {
	curl -fsSL --retry 3 -o "$work/$1" "$2"
	echo "$3  $work/$1" | sha256sum -c --quiet
	mkdir "$work/${1%%.*}"
	tar -xf "$work/$1" -C "$work/${1%%.*}" --strip-components=1
}
fetch zig.tar.xz "https://ziglang.org/download/$zig/zig-x86_64-linux-$zig.tar.xz" $zig_sha
fetch ghostty.tar.gz "https://release.files.ghostty.org/libghostty-vt/$version/libghostty-vt-$version.tar.gz" $version_sha

cd "$work/ghostty"
ZIG_GLOBAL_CACHE_DIR=$work/zig-packages "$work/zig/zig" build -Demit-lib-vt=true -Doptimize=ReleaseFast \
	-Dcpu=baseline -Demit-xcframework=false -Dapp-runtime=none --prefix "$work/built"

ld -r --force-group-allocation -o "$work/all.o" --whole-archive "$work/built/lib/libghostty-vt.a"
objcopy --wildcard --keep-global-symbol='ghostty_*' --strip-debug "$work/all.o"

rm -rf "$out/lib" "$out/include"
mkdir -p "$out/lib"
ar rcs "$out/lib/libghostty-vt.a" "$work/all.o"
cp -r "$work/built/include" "$out/include"
echo "$stamp" >"$out/stamp"
