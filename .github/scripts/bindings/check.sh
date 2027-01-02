#!/usr/bin/env bash
set -euo pipefail

packages=" $* "
status=0
target_dir="${CARGO_TARGET_DIR:-$PWD/target}"

app_packages=()
app_bindings=()
pkg_packages=()
pkg_bindings=()

for manifest in apps/*/*/App.toml; do
  app="$(dirname "$manifest")"
  bindings="$(sed -n '/^\[bindings\]/,/^\[/s/^path = "\(.*\)"/\1/p' "$manifest")"
  [[ -n "$bindings" ]] || continue
  cargo_manifest="$(sed -n 's/^cargo_manifest = "\(.*\)"/\1/p' "$manifest")"
  [[ -n "$cargo_manifest" ]] || continue
  package="$(sed -n '0,/^name = /s/^name = "\(.*\)"/\1/p' "$app/$cargo_manifest")"
  [[ "$packages" == *" -p $package "* ]] || continue
  app_packages+=("$package")
  app_bindings+=("$PWD/$app/$bindings")
done

for manifest in packages/*/Cargo.toml packages/*/*/Cargo.toml; do
  bindings="$(sed -n '/^\[package.metadata.bindings\]/,/^\[/s/^path = "\(.*\)"/\1/p' "$manifest")"
  [[ -n "$bindings" ]] || continue
  package="$(sed -n '0,/^name = /s/^name = "\(.*\)"/\1/p' "$manifest")"
  [[ "$packages" == *" -p $package "* ]] || continue
  pkg_packages+=("$package")
  pkg_bindings+=("$PWD/$(dirname "$manifest")/$bindings")
done

if ((${#app_packages[@]} > 0)); then
  build_args=()
  for package in "${app_packages[@]}"; do
    build_args+=(-p "$package")
  done
  cargo build --locked --quiet --bins "${build_args[@]}"
  pids=()
  for i in "${!app_packages[@]}"; do
    SABINE_BINDINGS="${app_bindings[$i]}" SABINE_BINDINGS_CHECK=1 "$target_dir/debug/${app_packages[$i]}" &
    pids+=($!)
  done
  for pid in "${pids[@]}"; do
    wait "$pid" || status=1
  done
fi

for i in "${!pkg_packages[@]}"; do
  SABINE_BINDINGS="${pkg_bindings[$i]}" SABINE_BINDINGS_CHECK=1 \
    cargo run --locked --quiet --all-features -p "${pkg_packages[$i]}" --example bindings || status=1
done

exit "$status"
