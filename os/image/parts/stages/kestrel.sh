#!/usr/bin/env bash
set -euo pipefail

luft="$(cd "$(dirname "$0")/../../../.." && pwd)"
destdir="$1"
work="${LUFT_BUILD:-/var/tmp/luft-build}/kestrel"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$work/cargo}"
# shellcheck source=kestrel/engine/desktop.env
source "$luft/kestrel/engine/desktop.env"

checkout() {
  local name="$1" revision="$2" folder="$work/${1,,}"
  git init -q "$folder"
  if ! git -C "$folder" cat-file -e "$revision^{commit}" 2>/dev/null; then
    git -C "$folder" fetch -q --depth=1 "https://github.com/Lantharos/$name.git" "$revision"
  fi
  git -C "$folder" checkout -q --detach --force "$revision"
}

install_desktop() {
  checkout Kestrel "$KESTREL_REV"
  checkout Adler "$ADLER_REV"
  checkout Roof "$ROOF_REV"
  ln -sfn "$luft" "$work/luft"
  (
    cd "$work/kestrel"
    unset RUSTC_WRAPPER
    cargo build --workspace --release --locked
    install -Dm755 "$CARGO_TARGET_DIR/release/kestrel" -t "$destdir/usr/bin"
    install -Dm755 "$CARGO_TARGET_DIR/release/kestrel-screencast" -t "$destdir/usr/libexec"
  )
  (
    cd "$work/roof"
    bun install --frozen-lockfile
    cargo build --workspace --release --locked
    install -Dm755 "$CARGO_TARGET_DIR"/release/{roof,wallpaper,roof-live,shell,roof-extensions,keyboard,guard,notices,daylight,screencast,peek,monument,prompt} \
      -t "$destdir/usr/libexec/roof"
    ln -s ../libexec/roof/roof "$destdir/usr/bin/roof"
  )
}

install_session() {
  local setup=()
  [[ -f "$work/session/build.ninja" ]] && setup+=(--reconfigure)
  meson setup "${setup[@]}" "$work/session" "$luft/kestrel/engine" --prefix=/usr --buildtype=release -Dsession_only=true
  DESTDIR="$destdir" meson install -C "$work/session" --quiet
  bun "$luft/os/image/parts/components/install.ts" "$destdir" --part kestrel
}

install_desktop
install_session
