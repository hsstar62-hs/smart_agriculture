#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
launcher="$repo_root/start-local.sh"
temp_root="$(mktemp -d)"
trap 'rm -rf "$temp_root"' EXIT

if [[ ! -f "$launcher" ]]; then
  printf 'FAIL: expected launcher at %s\n' "$launcher" >&2
  exit 1
fi

fixture="$temp_root/project"
mock_bin="$temp_root/bin"
call_log="$temp_root/calls.log"
mkdir -p "$fixture/node_modules/.bin" "$fixture/web/node_modules/.bin" "$mock_bin"
cp "$launcher" "$fixture/start-local.sh"
touch "$fixture/web/node_modules/.bin/vite"
chmod +x "$fixture/web/node_modules/.bin/vite"
printf 'VITE_SUPABASE_URL=http://127.0.0.1:54321\nVITE_SUPABASE_ANON_KEY=test-key\n' > "$fixture/web/.env.local"

for command_name in docker npx xdg-open npm; do
  cat > "$mock_bin/$command_name" << 'EOF'
#!/usr/bin/env bash
printf '%s %s\n' "${0##*/}" "$*" >> "$CALL_LOG"
EOF
  chmod +x "$mock_bin/$command_name"
done

export CALL_LOG="$call_log"
export PATH="$mock_bin:$PATH"

if "$fixture/start-local.sh" > "$temp_root/missing-cli.log" 2>&1; then
  printf 'FAIL: launcher should reject a missing project-local Supabase CLI\n' >&2
  exit 1
fi
if ! grep -Fq 'Supabase CLI 未安装' "$temp_root/missing-cli.log"; then
  printf 'FAIL: missing CLI error should explain how to install the project dependency\n' >&2
  exit 1
fi
if grep -Eq '^(npm|xdg-open) ' "$call_log"; then
  printf 'FAIL: launcher continued after detecting a missing Supabase CLI\n' >&2
  cat "$call_log" >&2
  exit 1
fi

touch "$fixture/node_modules/.bin/supabase"
chmod +x "$fixture/node_modules/.bin/supabase"
: > "$call_log"

if ! "$fixture/start-local.sh" > "$temp_root/output.log" 2>&1; then
  cat "$temp_root/output.log" >&2
  printf 'FAIL: launcher should succeed when prerequisites are available\n' >&2
  exit 1
fi

printf '%s\n' \
  'docker info' \
  'npm exec -- supabase start' \
  'npm exec -- supabase migration up --local' \
  'npm exec -- supabase db query --local create extension if not exists pg_cron with schema pg_catalog;' \
  'npm exec -- supabase db query --local --file /tmp/' \
  'xdg-open http://127.0.0.1:54323' \
  'npm --prefix web run dev -- --host 127.0.0.1 --open /ops/login' \
  > "$temp_root/expected-calls.log"
if ! sed -E 's#--file .*/supabase/local/simulated_telemetry_cleanup\.sql#--file /tmp/#' "$call_log" > "$temp_root/normalized-calls.log"; then
  printf 'FAIL: could not normalize the local-only cleanup path\n' >&2
  exit 1
fi
if ! diff -u "$temp_root/expected-calls.log" "$temp_root/normalized-calls.log"; then
  printf 'FAIL: launcher commands should run in the expected order\n' >&2
  exit 1
fi

printf 'VITE_SUPABASE_URL=http://127.0.0.1:54321\nVITE_SUPABASE_ANON_KEY=\n' > "$fixture/web/.env.local"
: > "$call_log"
if "$fixture/start-local.sh" > "$temp_root/missing-key.log" 2>&1; then
  printf 'FAIL: launcher should reject an empty VITE_SUPABASE_ANON_KEY\n' >&2
  exit 1
fi
if ! grep -Fq 'VITE_SUPABASE_ANON_KEY' "$temp_root/missing-key.log"; then
  printf 'FAIL: missing-key error should identify the required variable\n' >&2
  exit 1
fi
if grep -Eq '^(npm|xdg-open) ' "$call_log"; then
  printf 'FAIL: launcher started services despite missing configuration\n' >&2
  cat "$call_log" >&2
  exit 1
fi

printf 'VITE_SUPABASE_URL=https://example.supabase.co\nVITE_SUPABASE_ANON_KEY=test-key\n' > "$fixture/web/.env.local"
: > "$call_log"
if "$fixture/start-local.sh" > "$temp_root/remote-url.log" 2>&1; then
  printf 'FAIL: launcher should reject a non-local Supabase URL\n' >&2
  exit 1
fi
if ! grep -Fq '本地启动要求 VITE_SUPABASE_URL' "$temp_root/remote-url.log"; then
  printf 'FAIL: remote URL error should explain the local-only requirement\n' >&2
  exit 1
fi
if grep -Eq '^(npm|xdg-open) ' "$call_log"; then
  printf 'FAIL: launcher started services with a non-local Supabase URL\n' >&2
  cat "$call_log" >&2
  exit 1
fi

printf 'PASS: local startup order and Supabase configuration guards\n'
