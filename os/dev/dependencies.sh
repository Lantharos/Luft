#!/usr/bin/env bash
set -euo pipefail

dev="$(cd "$(dirname "$0")" && pwd)"

usage() {
  cat <<'USAGE'
Usage: os/dev/dependencies.sh [-y]

Installs what building and testing Luft needs as system packages, in one go:
os/image/packages/build.txt and os/dev/packages.txt. -y goes ahead without asking.
USAGE
}

case "${1:-}" in
  -h | --help) usage; exit 0 ;;
esac

mapfile -t packages < <(sort -u "$dev/../image/packages/build.txt" "$dev/packages.txt")
exec dnf install "$@" "${packages[@]}"
