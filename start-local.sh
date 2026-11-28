#!/usr/bin/env bash
set -Eeuo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
env_file="$project_root/web/.env.local"

if ! command -v docker > /dev/null 2>&1; then
  printf '未找到 Docker。请先安装并启动 Docker Desktop/Engine。\n' >&2
  exit 1
fi

if ! docker info > /dev/null 2>&1; then
  printf 'Docker 未运行。请启动 Docker 后再运行此脚本。\n' >&2
  exit 1
fi

if [[ ! -x "$project_root/node_modules/.bin/supabase" ]]; then
  printf 'Supabase CLI 未安装。请在项目根目录运行：npm install\n' >&2
  exit 1
fi

if [[ ! -f "$env_file" ]]; then
  printf '缺少 web/.env.local。首次配置请复制 web/.env.example，并填入本地 Supabase 的 ANON_KEY。\n' >&2
  exit 1
fi

if ! grep -Eq '^[[:space:]]*VITE_SUPABASE_URL[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$env_file"; then
  printf 'web/.env.local 中缺少 VITE_SUPABASE_URL。\n' >&2
  exit 1
fi

supabase_url="$(sed -n 's/^[[:space:]]*VITE_SUPABASE_URL[[:space:]]*=[[:space:]]*//p' "$env_file" | head -n 1)"
supabase_url="${supabase_url%%#*}"
supabase_url="${supabase_url//[[:space:]]/}"
supabase_url="${supabase_url#\"}"
supabase_url="${supabase_url%\"}"
supabase_url="${supabase_url#\'}"
supabase_url="${supabase_url%\'}"
case "$supabase_url" in
  http://127.0.0.1:* | http://localhost:* | https://127.0.0.1:* | https://localhost:*) ;;
  *)
    printf '本地启动要求 VITE_SUPABASE_URL 指向 localhost 或 127.0.0.1。\n' >&2
    exit 1
    ;;
esac

if ! grep -Eq '^[[:space:]]*VITE_SUPABASE_ANON_KEY[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$env_file"; then
  printf 'web/.env.local 中缺少 VITE_SUPABASE_ANON_KEY。请填入本地 Supabase 的 ANON_KEY，不要使用 SERVICE_ROLE_KEY。\n' >&2
  exit 1
fi

if [[ ! -x "$project_root/web/node_modules/.bin/vite" ]]; then
  printf '前端依赖尚未安装。请先运行：npm --prefix web install\n' >&2
  exit 1
fi

cd "$project_root"
printf '正在启动本地 Supabase...\n'
npm exec -- supabase start
printf '正在应用本地数据库迁移...\n'
npm exec -- supabase migration up --local
printf '正在配置本地模拟数据定期清理...\n'
npm exec -- supabase db query --local "create extension if not exists pg_cron with schema pg_catalog;"
npm exec -- supabase db query --local --file "$project_root/supabase/local/simulated_telemetry_cleanup.sql"

if command -v xdg-open > /dev/null 2>&1; then
  xdg-open 'http://127.0.0.1:54323' > /dev/null 2>&1 ||
    printf '无法自动打开 Supabase Studio，请访问 http://127.0.0.1:54323\n' >&2
else
  printf 'Supabase Studio: http://127.0.0.1:54323\n'
fi

printf '正在启动网页运维登录页... 按 Ctrl+C 停止网页服务。\n'
npm --prefix web run dev -- --host 127.0.0.1 --open /ops/login
