#!/usr/bin/env bash
set -euo pipefail

if [[ "$#" -ne 0 ]]; then
  printf '%s\n' 'This script does not accept arguments.' >&2
  exit 2
fi

docker_cmd="${DOCKER_BIN:-docker}"
if ! command -v "$docker_cmd" > /dev/null 2>&1; then
  printf '%s\n' 'Docker is required to create local MQTT credentials.' >&2
  exit 1
fi

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../../.." && pwd)"
config_dir="${MQTT_CONFIG_DIR:-$repo_root/infra/mqtt/config}"
password_file="$config_dir/password_file"
host_uid="$(id -u)"
host_gid="$(id -g)"

mkdir -p -- "$config_dir"
if [[ -e "$password_file" ]]; then
  printf 'Refusing to overwrite existing credentials: %s\n' "$password_file" >&2
  exit 1
fi

tmp_dir="$(mktemp -d "$config_dir/.credentials.XXXXXX")"
cleanup() {
  if [[ -d "${tmp_dir:-}" ]]; then
    rm -f -- "$tmp_dir/password_file"
    rmdir -- "$tmp_dir"
  fi
}
trap cleanup EXIT

"$docker_cmd" run --rm -it \
  --user "$host_uid:$host_gid" \
  -v "$tmp_dir:/mosquitto/config" \
  eclipse-mosquitto:2 \
  mosquitto_passwd -c /mosquitto/config/password_file gateway

"$docker_cmd" run --rm -it \
  --user "$host_uid:$host_gid" \
  -v "$tmp_dir:/mosquitto/config" \
  eclipse-mosquitto:2 \
  mosquitto_passwd /mosquitto/config/password_file bridge

chmod 640 -- "$tmp_dir/password_file"
"$docker_cmd" run --rm --user 0:0 \
  -v "$tmp_dir:/mosquitto/config" \
  --entrypoint chgrp \
  eclipse-mosquitto:2 \
  1883 /mosquitto/config/password_file
if ! ln -- "$tmp_dir/password_file" "$password_file"; then
  printf 'Refusing to overwrite existing credentials: %s\n' "$password_file" >&2
  exit 1
fi

printf 'Created local MQTT credentials at %s (permissions 0640; readable by the Mosquitto group).\n' "$password_file"
printf '%s\n' 'Use the separate gateway and bridge accounts when configuring local clients.'
