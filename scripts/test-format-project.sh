#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
runner="$repo_root/scripts/format-project.sh"
temp_root="$(mktemp -d)"
fixture="$temp_root/项目 with spaces"
trap 'rm -rf "$temp_root"' EXIT

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

mkdir -p \
  "$fixture/src 组件" \
  "$fixture/supabase/migrations" \
  "$fixture/supabase/snippets" \
  "$fixture/scripts" \
  "$fixture/infra" \
  "$fixture/.temp" \
  "$fixture/test-results" \
  "$fixture/playwright-report" \
  "$fixture/dist" \
  "$fixture/output" \
  "$fixture/docs/superpowers"

printf "const title='tomato'\nconsole.log(title)\n" > "$fixture/src 组件/主页面.ts"
printf '# greenhouse\n\nthis   is   a   report\n' > "$fixture/README.md"
printf 'select id,name from public.devices where id=1;\n' > "$fixture/supabase/migrations/001.sql"
printf '#!/usr/bin/env bash\nif true;then echo ready;fi\n' > "$fixture/scripts/启动脚本.sh"
printf 'project_id="demo"\n[api]\nport=54321\n' > "$fixture/infra/config file.toml"
printf 'do-not-format-this-secret\n' > "$fixture/.env.local"
printf 'const generated={value:"untouched"}\n' > "$fixture/dist/generated.ts"
printf '# Generated report\n\nkeep   spacing\n' > "$fixture/output/report.md"
printf '# Internal design\n\nkeep   spacing\n' > "$fixture/docs/superpowers/spec.md"
printf '{"lock":  "unchanged"}\n' > "$fixture/package-lock.json"
printf '{"ref":  "untouched"}\n' > "$fixture/.temp/linked-project.json"
printf '{"status":  "untouched"}\n' > "$fixture/test-results/.last-run.json"
printf 'select  id from private.draft;\n' > "$fixture/supabase/snippets/draft.sql"
printf '{  "secret":  "untouched"}\n' > "$fixture/.env.private.json"
printf 'if true;then echo secret;fi\n' > "$fixture/scripts/.env.private.sh"
printf 'select  secret from private.credentials;\n' > "$fixture/supabase/.env.private.sql"
printf 'secret="untouched"\n' > "$fixture/infra/.env.private.toml"
printf "const clock='needs formatting'\nconsole.log(clock)\n" > "$fixture/clock.ts"

protected_files=(
  "$fixture/.env.local"
  "$fixture/dist/generated.ts"
  "$fixture/output/report.md"
  "$fixture/docs/superpowers/spec.md"
  "$fixture/package-lock.json"
  "$fixture/.temp/linked-project.json"
  "$fixture/test-results/.last-run.json"
  "$fixture/supabase/snippets/draft.sql"
  "$fixture/.env.private.json"
  "$fixture/scripts/.env.private.sh"
  "$fixture/supabase/.env.private.sql"
  "$fixture/infra/.env.private.toml"
)
for file in "${protected_files[@]}"; do
  cp -- "$file" "$file.before"
done

if ! bash "$runner" write "$fixture"; then
  fail 'format mode should format files in a target root with spaces and non-ASCII characters'
fi

for file in "${protected_files[@]}"; do
  cmp -s -- "$file.before" "$file" || fail "excluded file was modified: ${file#"$fixture/"}"
done
grep -Fq "const clock = 'needs formatting'" "$fixture/clock.ts" || fail 'source files containing lock must be formatted'

check_file="$fixture/src 组件/主页面.ts"
cp -- "$check_file" "$check_file.before-check"
printf "const title='needs formatting'\nconsole.log(title)\n" > "$check_file"
cp -- "$check_file" "$check_file.unformatted"
if bash "$runner" check "$fixture" > "$temp_root/check.log" 2>&1; then
  fail 'check mode should reject an unformatted source file'
fi
cmp -s -- "$check_file.unformatted" "$check_file" || fail 'check mode modified a source file'
cp -- "$check_file.before-check" "$check_file"

empty_path="$temp_root/empty-path"
mkdir -- "$empty_path"
printf "const title='unformatted before missing tools'\nconsole.log(title)\n" > "$check_file"
cp -- "$check_file" "$check_file.before-missing-tools"
if PATH="$empty_path" /bin/bash "$runner" check "$fixture" > "$temp_root/missing-tool.log" 2>&1; then
  fail 'check mode should reject missing external formatters'
fi
grep -Eq 'shfmt|pg_format' "$temp_root/missing-tool.log" || fail 'missing-tool error should name the required formatter'
for file in "${protected_files[@]}"; do
  cmp -s -- "$file.before" "$file" || fail "missing-tool check modified an excluded file: ${file#"$fixture/"}"
done
cmp -s -- "$check_file.before-missing-tools" "$check_file" || fail 'missing-tool check modified source files'

printf 'All formatter runner fixture cases passed.\n'
