"""DRC を実行して結果を書く（KiCad 7 の kicad-cli には DRC が無いので pcbnew で行う）

  python3 drc.py <.kicad_pcb> <レポートの出力先>
"""
import sys

import pcbnew

pcb, rpt = sys.argv[1], sys.argv[2]
b = pcbnew.LoadBoard(pcb)
pcbnew.ZONE_FILLER(b).Fill(b.Zones())
b.BuildConnectivity()
pcbnew.WriteDRCReport(b, rpt, pcbnew.EDA_UNITS_MILLIMETRES, True)
text = open(rpt, encoding="utf-8").read()
for line in text.splitlines():
    if line.startswith("** Found"):
        print(line)
# 標準ライブラリがこの環境の fp-lib-table に無いだけの警告は除いて数える
bad = [l for l in text.splitlines() if l.startswith("[") and not l.startswith("[lib_footprint_issues]")]
print("DRC: %d issue(s) other than library-table warnings" % len(bad))
sys.exit(1 if bad else 0)
