#!/usr/bin/env bash
set -euo pipefail

package="$1"
repository="$2"
patches="$(cd "$(dirname "$0")/$package/patches" && pwd)"
source="$(mktemp -d)"
trap 'rm -rf "$source"' EXIT

git clone --quiet --depth=1 "$repository" "$source"
total=0
applying=0
rows=""
for patch in "$patches"/*.patch; do
  total=$((total + 1))
  if git -C "$source" apply --check "$patch" 2>/dev/null; then
    applying=$((applying + 1))
    rows+="| ${patch##*/} | applies |"$'\n'
  elif git -C "$source" apply --check --reverse "$patch" 2>/dev/null; then
    rows+="| ${patch##*/} | already upstream |"$'\n'
    echo "::warning::$package: ${patch##*/} is already upstream" >&2
  else
    rows+="| ${patch##*/} | conflicts |"$'\n'
    echo "::warning::$package: ${patch##*/} conflicts with upstream" >&2
  fi
done

printf '## %s %s (%s)\n\n' "$package" "$(git -C "$source" symbolic-ref --short HEAD)" "$(git -C "$source" rev-parse --short=12 HEAD)"
printf '%s of %s patches apply.\n\n' "$applying" "$total"
printf '| Patch | Result |\n| --- | --- |\n%s\n' "$rows"
