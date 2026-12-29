#!/usr/bin/bash
set -euo pipefail

stage="$1"
usr="$stage/usr"
build="$2"
target=${CARGO_TARGET_DIR:-target}
kestrel=${CARGO_TARGET_DIR:-../kestrel/target}
roof=${CARGO_TARGET_DIR:-../roof/target}
(cd ../kestrel && cargo build --workspace --locked)
(cd ../roof && cargo build --workspace --locked --exclude wallpaper && cargo build --release --locked -p wallpaper)
cargo build --locked -p kestrel-wrapper -p luft-session-manager -p luft-settings -p luft-search -p luft-post
desktop/install.sh "$stage" "$build"
install -s "$target"/debug/{kestrel-wrapper,luft-session-manager,luft-settings,luft-search,luft-post} "$usr/libexec/"
install -s "$kestrel"/debug/kestrel "$usr/bin/"
mkdir -p "$usr/libexec/roof" "$usr/lib/luft-greeter" "$usr/lib/tmpfiles.d" "$usr/share/dbus-1"/{system-services,system.d}
install -s "$roof"/debug/{roof,parts,roof-live,guard,notices,daylight,screencast,tandem} "$usr/libexec/roof/"
../roof/tools/link.sh "$usr/libexec/roof"
rm "$usr/libexec/roof/parts"
install -s "$roof"/release/wallpaper "$usr/libexec/roof/"
ln -s ../libexec/roof/roof "$usr/bin/roof"

data=security/crates/greeter/data
substitute() {
    sed -e 's|@bindir@|/usr/bin|g' -e 's|@libexecdir@|/usr/libexec|g' "$1" >"$2"
}
mkdir -p "$usr/lib/systemd/system/greetd.service.d"
substitute "$data/greetd.service.conf" "$usr/lib/systemd/system/greetd.service.d/luft-greeter.conf"
substitute "$data/greetd.toml" "$usr/lib/luft-greeter/greetd.toml"
substitute "$data/luft-greeter.service" "$usr/lib/systemd/system/luft-greeter.service"
substitute "$data/com.lantharos.Greeter1.service" "$usr/share/dbus-1/system-services/com.lantharos.Greeter1.service"
install -m644 "$data/com.lantharos.Greeter1.conf" "$usr/share/dbus-1/system.d/"
install -m644 "$data/luft-greeter.tmpfiles" "$usr/lib/tmpfiles.d/luft-greeter.conf"
