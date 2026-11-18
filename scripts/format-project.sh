#!/usr/bin/env bash
set -euo pipefail

script_dir="${BASH_SOURCE[0]%/*}"
repo_root="$(cd -- "$script_dir/.." && pwd -P)"
mode="${1:-}"
target_root="${2:-$repo_root}"

fail() {
  printf 'format-project: %s\n' "$1" >&2
  exit 1
}

if [[ "$mode" != write && "$mode" != check ]]; then
  fail 'usage: scripts/format-project.sh write|check [target-root]'
fi

[[ -d "$target_root" ]] || fail "target directory does not exist: $target_root"
target_root="$(cd -- "$target_root" && pwd -P)"

export PATH="$repo_root/node_modules/.bin:$PATH"
prettier="$repo_root/node_modules/.bin/prettier"
taplo="$repo_root/node_modules/.bin/taplo"

[[ -x "$prettier" ]] || fail 'Prettier is missing; run npm ci from the repository root.'
[[ -x "$taplo" ]] || fail 'Taplo is missing; run npm ci from the repository root.'

for tool in shfmt pg_format; do
  if ! command -v "$tool" > /dev/null 2>&1; then
    case "$tool" in
      shfmt) fail 'shfmt v3.14.1 is required; install it with the command in CONTRIBUTING.md.' ;;
      pg_format) fail 'pg_format v5.11 is required; install it with the command in CONTRIBUTING.md.' ;;
    esac
  fi
done

shfmt_version="$(shfmt --version 2>&1)"
[[ "$shfmt_version" == v3.14.1 ]] || fail "expected shfmt v3.14.1, found $shfmt_version"
pg_format_version="$(pg_format --version 2>&1)"
[[ "$pg_format_version" == 'pg_format version 5.11' ]] || fail "expected pg_format v5.11, found $pg_format_version"

mapfile -d '' -t prettier_files < <(
  find "$target_root" \
    \( -type d \( -name .git -o -name node_modules -o -name dist -o -name build -o -name coverage -o -name output -o -name .playwright-cli -o -name .superpowers -o -name .temp -o -name test-results -o -name playwright-report \) -prune \) -o \
    \( -type f \
    \( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.yaml' -o -name '*.yml' -o -name README.md -o -name CONTRIBUTING.md \) \
    ! -name '.env*' \
    ! \( -name package-lock.json -o -name npm-shrinkwrap.json -o -name yarn.lock -o -name pnpm-lock.yaml -o -name bun.lock -o -name bun.lockb \) \
    ! -path "$target_root/docs/superpowers/*" \
    -print0 \)
)
mapfile -d '' -t shell_files < <(
  find "$target_root" \
    \( -type d \( -name .git -o -name node_modules -o -name dist -o -name build -o -name coverage -o -name output -o -name .playwright-cli -o -name .superpowers -o -name .temp -o -name test-results -o -name playwright-report \) -prune \) -o \
    \( -type f -name '*.sh' ! -name '.env*' -print0 \)
)
mapfile -d '' -t sql_files < <(
  find "$target_root" \
    \( -type d \( -name .git -o -name node_modules -o -name dist -o -name build -o -name coverage -o -name output -o -name .playwright-cli -o -name .superpowers -o -name .temp -o -name test-results -o -name playwright-report \) -prune \) -o \
    \( -type f -name '*.sql' ! -name '.env*' ! -path "$target_root/supabase/snippets/*" -print0 \)
)
mapfile -d '' -t toml_files < <(
  find "$target_root" \
    \( -type d \( -name .git -o -name node_modules -o -name dist -o -name build -o -name coverage -o -name output -o -name .playwright-cli -o -name .superpowers -o -name .temp -o -name test-results -o -name playwright-report \) -prune \) -o \
    \( -type f -name '*.toml' ! -name '.env*' -print0 \)
)

if ((${#prettier_files[@]})); then
  if [[ "$mode" == write ]]; then
    "$prettier" --config "$repo_root/.prettierrc.json" --write "${prettier_files[@]}"
  else
    "$prettier" --config "$repo_root/.prettierrc.json" --check "${prettier_files[@]}"
  fi
fi

if ((${#shell_files[@]})); then
  if [[ "$mode" == write ]]; then
    shfmt -i 2 -ci -sr -w "${shell_files[@]}"
  else
    shfmt -i 2 -ci -sr -d "${shell_files[@]}"
  fi
fi

if ((${#sql_files[@]})); then
  if [[ "$mode" == write ]]; then
    pg_format -X -u 1 -s 2 -i "${sql_files[@]}"
  else
    sql_status=0
    for file in "${sql_files[@]}"; do
      formatted_file="$(mktemp)"
      if ! pg_format -X -u 1 -s 2 "$file" > "$formatted_file"; then
        rm -f -- "$formatted_file"
        fail "pg_format could not parse $file"
      fi
      if ! diff -u -- "$file" "$formatted_file"; then
        sql_status=1
      fi
      rm -f -- "$formatted_file"
    done
    ((sql_status == 0)) || exit "$sql_status"
  fi
fi

if ((${#toml_files[@]})); then
  if [[ "$mode" == write ]]; then
    "$taplo" fmt --no-auto-config --option "indent_string='  '" "${toml_files[@]}"
  else
    "$taplo" fmt --check --no-auto-config --option "indent_string='  '" "${toml_files[@]}"
  fi
fi

printf 'Project formatting %s completed.\n' "$mode"
