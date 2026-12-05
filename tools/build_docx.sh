#!/usr/bin/env bash
# 仕様書の md（正本）から Word 版（.docx）を作る。
#   使い方: tools/build_docx.sh [出力先フォルダ]   （既定は build/docs）
#   必要なもの: pandoc 3.x
# 書式（フォント・見出しの色・表の罫線・A4）は docs/reference.docx から取る。
# 図の説明は md の「図 n　…」の行をそのまま使う（画像の代替テキストは説明にしない）。
# 目次は Word で開いたときに更新する（「フィールドを更新しますか」に「はい」）。
set -euo pipefail
export LANG=C.UTF-8 LC_ALL=C.UTF-8   # 日本語の引数（目次の見出しなど）を正しく渡す
cd "$(dirname "$0")/.."
OUT="${1:-build/docs}"
mkdir -p "$OUT"
shopt -s nullglob
n=0
for md in docs/*.md; do
  name="$(basename "$md" .md)"
  pandoc "$md" \
    --from=markdown-smart-implicit_figures \
    --to=docx \
    --reference-doc=docs/reference.docx \
    --resource-path=docs \
    --toc --toc-depth=3 \
    --metadata toc-title="目次" \
    --output="$OUT/$name.docx"
  echo "作成: $OUT/$name.docx"
  n=$((n + 1))
done
[ "$n" -gt 0 ] || { echo "docs/*.md が見つかりません" >&2; exit 1; }
