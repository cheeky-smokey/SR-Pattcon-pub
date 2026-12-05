"""シルクの文字・線が GND 以外の配線（同じ面の銅箔の線）に重なっていないか調べる

  python3 silk_check.py <.kicad_pcb>   （部品の外形の線は箱で比べるので出ることがある。文字が出なければよい）
"""
import sys
import pcbnew
b = pcbnew.LoadBoard(sys.argv[1])
MM = 1e6
side = {pcbnew.F_SilkS: pcbnew.F_Cu, pcbnew.B_SilkS: pcbnew.B_Cu}
tracks = []
for t in b.GetTracks():
    if t.GetClass() == "PCB_TRACK" and t.GetNetname() != "GND":
        tracks.append(t)
def seg_box_hit(t, bb, layer):
    if t.GetLayer() != layer:
        return False
    w = t.GetWidth() / 2
    x1, y1, x2, y2 = t.GetStart().x, t.GetStart().y, t.GetEnd().x, t.GetEnd().y
    L, R, T, B = bb.GetLeft(), bb.GetRight(), bb.GetTop(), bb.GetBottom()
    # 線を細かく分けて箱と比べる
    n = max(2, int(((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5 / (0.2 * MM)))
    for i in range(n + 1):
        x = x1 + (x2 - x1) * i / n; y = y1 + (y2 - y1) * i / n
        if L - w <= x <= R + w and T - w <= y <= B + w:
            return True
    return False
items = []
for d in b.GetDrawings():
    if d.GetLayer() in side and d.GetClass() == "PCB_TEXT":
        items.append(("board", d.GetText(), d))
for fp in b.GetFootprints():
    for it in [fp.Reference(), fp.Value()] + list(fp.GraphicalItems()):
        if it.GetLayer() in side and (it.GetClass() != "FP_TEXT" or it.IsVisible()):
            label = it.GetText() if hasattr(it, "GetText") else it.GetClass()
            items.append((fp.GetReference(), label, it))
bad = gfx = 0
for owner, label, it in items:
    bb = it.GetBoundingBox()
    hits = sorted({t.GetNetname() for t in tracks if seg_box_hit(t, bb, side[it.GetLayer()])})
    if hits:
        if "TEXT" in it.GetClass():
            bad += 1
        else:
            gfx += 1
        print("%-6s %-38s %s  (%.1f,%.1f)-(%.1f,%.1f) over %s" % (owner, label[:38], pcbnew.LayerName(it.GetLayer()),
              bb.GetLeft()/MM, bb.GetTop()/MM, bb.GetRight()/MM, bb.GetBottom()/MM, ",".join(hits)))
print("silk texts over signal/power tracks: %d (outlines/graphics: %d)" % (bad, gfx))
