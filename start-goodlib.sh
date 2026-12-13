#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[GoodLib] Không tìm thấy Node.js. Vui lòng cài Node.js 24.x trước khi chạy." >&2
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[GoodLib] Đang cài đặt các gói phụ thuộc bằng npm ci..."
  npm ci
fi

exec npm run start:quick
