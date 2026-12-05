#!/bin/sh
# 部品ライブラリ → 回路図 → PCB → DRC → ガーバー・ドリル・PDF・画像・レジストエリア図・外観イメージ を作り直す（KiCad 7 の kicad-cli と pcbnew）
#   cd hardware/kicad && sh scripts/build_all.sh
set -e
cd "$(dirname "$0")/.."
P=SR-Pattcon-IF
OUT=output

python3 scripts/gen_lib.py $P
python3 scripts/gen_sch.py $P
python3 scripts/gen_pcb.py $P 2>&1 | grep -v "memory leak" || true
python3 scripts/drc.py $P/$P.kicad_pcb $OUT/drc.rpt 2>&1 | grep -v "memory leak"
python3 scripts/silk_check.py $P/$P.kicad_pcb 2>&1 | grep -v "memory leak\|MGRAPHIC" || true

rm -rf $OUT/gerber && mkdir -p $OUT/gerber
kicad-cli pcb export gerbers -o $OUT/gerber/ --subtract-soldermask \
  -l F.Cu,B.Cu,F.SilkS,B.SilkS,F.Mask,B.Mask,Edge.Cuts $P/$P.kicad_pcb >/dev/null
kicad-cli pcb export drill -o $OUT/gerber/ --format excellon -u mm --excellon-separate-th \
  --generate-map --map-format pdf $P/$P.kicad_pcb >/dev/null
rm -f $OUT/${P}_gerber.zip
(cd $OUT/gerber && zip -q ../${P}_gerber.zip *.g* *.drl)

kicad-cli sch export pdf -o $OUT/${P}_schematic.pdf $P/$P.kicad_sch >/dev/null
kicad-cli pcb export pdf -o $OUT/${P}_pcb_front.pdf -l F.Cu,F.SilkS,Edge.Cuts --ibt $P/$P.kicad_pcb >/dev/null
kicad-cli pcb export pdf -o $OUT/${P}_pcb_back.pdf -l B.Cu,B.SilkS,Edge.Cuts --ibt --mirror $P/$P.kicad_pcb >/dev/null

# 画像（README 用。表・裏・並べたもの）
python3 scripts/preview.py $P/$P.kicad_pcb $OUT
# レジストエリア図（レジストがかかる所と、開いている所＝ランド）
python3 scripts/mask_view.py $P/$P.kicad_pcb $OUT 2>&1 | grep -v "memory leak"
# 外観イメージ（配線・レジスト・シルク・穴を重ねた、出来上がりの基板の見た目）
python3 scripts/board_view.py $P/$P.kicad_pcb $OUT 2>&1 | grep -v "memory leak"
echo "done: $OUT/"
