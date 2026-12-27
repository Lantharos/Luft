#!/usr/bin/env bash
set -euo pipefail

cd "$1"
for wait in 5 15 30 60; do
  bun install --frozen-lockfile && exit
  sleep "$wait"
done
bun install --frozen-lockfile
