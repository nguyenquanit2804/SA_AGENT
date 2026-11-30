#!/usr/bin/env bash
# Tạo store demo review trên KBM: sa-review serve --store <dir> để mở giao diện.
# Version 1 = DEMO-KBM/04-model.yaml (draft, không publish vì còn ERROR ở profile approved).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; eng="$here/../.."; dir="${1:?Cách dùng: setup.sh <store dir mới>}"
[ -e "$dir/store.json" ] && { echo "Đã có store ở $dir, không ghi đè."; exit 1; }
cd "$eng"
npx tsx src/baseline-cli.ts init --store "$dir" --project PRJ-KBM --grants "$here/grants.yaml"
npx tsx src/baseline-cli.ts create --store "$dir" --model ../architecture_ai_vi/DEMO-KBM/04-model.yaml --actor sa.arch
npx tsx src/review-cli.ts open --store "$dir" --package "$here/candidate.yaml" --actor sa.arch
echo "Xong. Chạy: npm run review -- serve --store $dir --port 4317"
