#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v arduino-cli >/dev/null 2>&1; then
  printf 'arduino-cli is not installed or not on PATH. See this project README for setup.\n' >&2
  exit 127
fi

arduino-cli compile \
  --fqbn esp32:esp32:esp32 \
  --output-dir "$project_dir/build" \
  "$project_dir"
