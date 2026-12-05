"""PCB（SR-Pattcon-IF.kicad_pcb）を作る: 外形・部品配置・配線・GND ベタ・シルク。KiCad 7 の pcbnew で動かす。

  python3 gen_pcb.py <プロジェクトのフォルダ>

座標は mm。基板は (100, 50)〜(150, 100) の 50 x 50 mm（M5Stack モジュールのテンプレートと同じ）。
"""
import os
import re
import sys

import pcbnew

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import srif_design as D  # noqa: E402

MM = pcbnew.FromMM
FP_DIR = "/usr/share/kicad/footprints"


def V(x, y):
    return pcbnew.VECTOR2I(MM(x), MM(y))


# ---- 部品の位置 ----------------------------------------------------------------
PLACE = {   # 参照: (x, y, 角度)。J2 は 1 番ピン、ほかは中心
    # M5-Bus の中心。位置はテンプレートと同じ（rev.C）。1 番は左上 (104.73, 57.22)、奇数が左（外側）の列、偶数が右（内側）の列
    # （M5Stack Proto 基板 1322 V1.1 の部品面のシルクと同じ並び）。rev.B までは奇数と偶数の列が逆だった
    "J1": (106.0, 75.0, 0),
    # XH（J2）は上の辺（2026-11-19。それまでは下の辺）。差し込み口を上に向けるので 180 度回し、1 番が右（x=133.5）、8 番が左（x=116.0）。
    # 本体は y 48.0〜59.9（上の辺から約 2 mm はみ出す）。その下に U1・U2、U3・C1・F1 を置く（下の辺の XH の分だけ 5.9 mm 下げた）
    "J2": (133.5, 57.4, 180),
    "U1": (117.0, 69.0, 0),       # 入力 4 本（LV 列 x=111.92、HV 列 x=122.08）
    "U2": (132.0, 69.0, 0),       # 出力 1 本（LV 列 x=126.92、HV 列 x=137.08）
    "U3": (120.82, 86.6, 0),      # DROK 200548 の中心。ピンの列は x=129.3（上から EN 81.52、IN+ 84.06、IN- 86.6、OUT- 89.14、OUT+ 91.68）
                                  # MINI-360 の穴（共用パターン）: IN- (111.9, 81.15)、IN+ (111.9, 90.294)、OUT- (127.14, 81.15)、OUT+ (127.14, 90.294)
    # C1・F1 は寝かせて付ける（rev.B）。リードを縦に並べ、本体は右へ寝かせる（シルクの外形が寝かせた本体）。
    # U3 のすぐ右（x=131.7）に、C1 を上（U2 の下）、F1 をその下に置く
    "C1": (131.7, 82.8, 0),       # 入力の 100 µF。+（1 番）が下 82.8、-（2 番）が上 80.3。寝かせた本体は y 78.4〜84.7、x 132.6〜144.2
    "F1": (131.7, 91.08, 0),      # ポリスイッチ（保持電流 1.0 A、ラジアルリード。背の高い品は寝かせるとシルクの四角より右へ出る）。1 番（U3 の OUT+ 側）が上 88.54、2 番（XH3 側）が下 93.62
                                  # シルクの外形は C1 と同じ大きさで y 87.9〜94.2、x 132.7〜144.3
}
for ref, (size, x, y) in D.HOLES.items():
    PLACE[ref] = (x, y, 0)

# ---- 配線: (ネット, 層, 幅, [点...]) -------------------------------------------------
F, B = "F", "B"
ROUTES = [
    # M5-Bus → U1・U2 の LV（rev.C）。J1 の右（内側）の列: 4 番 IN1 59.76、10 番 ICD 67.38、12 番 3V3 69.92、16 番 ONS 75.0、
    # 20 番 IPC 80.08、28 番 5V 90.24。左（外側）の列: 1・3・5 番 GND 57.22〜62.30、15 番 INP 75.0、25・27・29 番 HPWR 87.70〜92.78。
    # J1 の右の列の SMD パッドは x=109.77 まで出るので、J1 と U1 の LV 列の間の縦の通り道は x=110.4（F）と 110.42（B）の 1 本ずつ。
    # U1・U2 の行（上から）: LV 列 = LV4・LV3・LV・GND・LV2・LV1、HV 列 = HV4・HV3・HV・GND・HV2・HV1
    #   y = 62.65、65.19、67.73、70.27、72.81、75.35（モジュールはシルク面を上にして 180 度回して付ける）
    # U1 のチャネル 1〜4 は XH4〜7 の順（rev.61）: LV1・HV1 = INP・ONP（XH4）、LV2・HV2 = ICD・OCD（XH5）、
    # LV3・HV3 = IN1・ON1（XH6）、LV4・HV4 = IPC・OPC（XH7）
    # IN1（4 番）→ U1 の LV3、ICD（10 番）→ U1 の LV2: 通り道（F.Cu、x=110.4）を下って横から入る（上下に重ならない）
    ("IN1", F, 0.25, [(108.5, 59.76), (110.4, 59.76), (110.4, 64.72), (110.87, 65.19), (111.92, 65.19)]),
    ("ICD", F, 0.25, [(108.5, 67.38), (110.4, 67.38), (110.4, 72.34), (110.87, 72.81), (111.92, 72.81)]),
    # 3V3: M5-Bus 12 → 裏の通り道（x=110.42）を少し上って U1 の LV（67.73）→ 表で U1 の中へ出て、HV の行 67.73 と GND 70.27 の間
    #   （y=69.0）を抜けて U2 の LV（F.Cu）。太さ: ピン・パッドの間を抜ける所は 0.4 mm（すき間 0.2 mm 以上）、広い所は 0.5 mm
    (D.V33, B, 0.4, [(108.5, 69.92), (109.9, 69.92), (110.42, 69.4), (110.42, 68.2), (110.89, 67.73), (111.92, 67.73)]),
    (D.V33, F, 0.5, [(111.92, 67.73), (113.3, 67.73), (113.3, 69.0), (120.6, 69.0)]),
    (D.V33, F, 0.4, [(120.6, 69.0), (125.65, 69.0), (126.92, 67.73)]),
    # ONS（16 番）→ U1 の下（y=77.0）を右へ → U2 の LV1（下の行）
    ("ONS", F, 0.25, [(108.5, 75.0), (110.4, 75.0), (110.4, 76.6), (110.8, 77.0), (125.27, 77.0), (126.92, 75.35)]),
    # INP（15 番、左の列）→ 右の列の 14・16 番の間を抜けて通り道（B.Cu）を少し下りて U1 の LV1（下の行）
    ("INP", B, 0.25, [(104.73, 75.0), (106.0, 73.73), (110.42, 73.73), (110.42, 74.82), (110.95, 75.35), (111.92, 75.35)]),
    # IPC は裏で U3 の上（y=78.81）を通って、U1 の中（x=113.3）を上り、LV4（上の行）へ中から入る
    ("IPC", B, 0.25, [(108.5, 80.08), (110.0, 80.08), (111.27, 78.81), (113.3, 78.81), (113.3, 63.5), (112.45, 62.65),
                      (111.92, 62.65)]),
    # XH（上の辺。左から 8 INS・7 OPC・6 ON1・5 OCD・4 ONP・3 6V・2 GND・1 5V）→ すぐ下の U1 の HV へ。
    # OPC は表で HV4 へ左から。ON1 は裏で U1 の中（x=120.6）を下りて HV3 へ左から。OCD・ONP は裏で U1 の HV 列と U2 の LV 列の
    # 間（x=123.95・124.5）を下りて HV2・HV1 へ右から（表のこの間は 3V3・5V が横切る）
    ("OPC", F, 0.25, [(118.5, 57.4), (118.5, 61.2), (119.95, 62.65), (122.08, 62.65)]),
    ("ON1", B, 0.25, [(121.0, 57.4), (121.0, 58.6), (120.6, 59.0), (120.6, 64.4), (121.39, 65.19), (122.08, 65.19)]),
    ("OCD", B, 0.25, [(123.5, 57.4), (123.5, 58.9), (123.95, 59.35), (123.95, 72.81), (122.08, 72.81)]),
    ("ONP", B, 0.25, [(126.0, 57.4), (126.0, 58.9), (124.5, 60.4), (124.5, 75.35), (122.08, 75.35)]),
    # INS（XH8、左の端）→ XH のパッドの上（辺の側、y=54.75。XH の本体の下）を右へ → 右の通り道（x=139.5）を下りて U2 の HV1（下の行）へ右から
    ("INS", F, 0.25, [(116.0, 57.4), (116.0, 55.6), (116.85, 54.75), (138.65, 54.75), (139.5, 55.6), (139.5, 74.5),
                      (138.65, 75.35), (137.08, 75.35)]),
    # 5V（rev.59）: M132 が M5-Bus 28 番（J1 の右の列の下）に出す 5 V を受けて、U1・U2 の HV と XH1 へ（この基板では 5 V を作らない）。
    # 28 番から裏で右へ出し（MINI-360 の IN+ の穴を上に避ける）、U1 の中を上る裏の線（x=114）で U1 の HV へ
    (D.V5, B, 0.6, [(108.5, 90.24), (109.9, 90.24), (110.42, 89.72), (110.42, 88.92), (110.94, 88.4), (113.5, 88.4),
                    (114.0, 87.9), (114.0, 67.73), (122.08, 67.73)]),   # U1 の HV のパッドへは同じ高さからまっすぐ中心へ入る
    (D.V5, F, 0.4, [(122.08, 67.73), (123.35, 66.46), (135.81, 66.46), (137.08, 67.73)]),   # U2 の LV のパッドの間を抜けるので 0.4 mm
    (D.V5, F, 0.6, [(133.5, 57.4), (133.5, 66.46)]),   # XH1 → U2 の中を下りて上の 5V の線へ
    # HPWR（9 V、rev.59）: M5-Bus 25・27・29 番（J1 の左の列の下 3 つ。表の SMD パッドの先を x=103.0 の縦の線でまとめる）→ J1 の下を右へ →
    # x=111.4 を上って U3 の下（U3 のシルクの EN と IN+ の文字の間の y=82.8）を通し、U3 の IN+ と C1 の +
    (D.HPWR, F, 0.8, [(103.0, 87.70), (103.0, 92.78), (103.0, 93.6), (103.8, 94.4), (110.6, 94.4), (111.4, 93.6), (111.4, 84.3),
                      (112.9, 82.8), (127.6, 82.8), (128.86, 84.06), (129.3, 84.06)]),
    (D.HPWR, F, 0.8, [(129.3, 84.06), (130.44, 84.06), (131.7, 82.8)]),   # IN+ → C1 の +（右上）
    # 6V（rev.59）: U3 の OUT+ → F1 の 1 番（上）
    (D.V6, F, 0.8, [(129.3, 91.68), (131.7, 89.28), (131.7, 88.54)]),
    # MINI-360（U3 の共用パターン）: IN+ は HPWR の縦の線（x=111.4）の上、IN-・OUT- は GND ベタ、OUT+ は DROK の OUT+ へつなぐ。
    # HPWR の横の線（y=82.8）に掛からないよう、上の 2 つ（IN-・OUT-）は y=81.15
    (D.V6, F, 0.8, [(127.14, 90.294), (128.526, 91.68), (129.3, 91.68)]),
    # F1 の 2 番（下）→ F1 の下（y=95.0）を右へ → 右の辺の通り道（x=145.0、寝かせた C1・F1 の先と縦書きの文字の間）を上る →
    # 太いビア 2 本（約 1 A。1 本で約 2 A 流せるので余裕を持たせる）で裏へ → U2 の上（y=60.0。XH のパッドと U2 の上の行の間）を左へ → XH3（選針ソレノイド）
    (D.V6S, F, 0.8, [(131.7, 93.62), (133.08, 95.0), (144.2, 95.0), (145.0, 94.2), (145.0, 60.0)]),
    (D.V6S, B, 0.8, [(145.0, 61.7), (145.0, 60.0), (129.5, 60.0), (128.5, 59.0), (128.5, 57.4)]),
]
VIAS = [  # (ネット, x, y)
    # GND のつなぎ（表と裏のベタ）。U1 の中の下（117.0, 73.0）は、表で 3V3・ONS に囲まれる島（U1・U2 の GND のパッドがある）を裏へつなぐ
    (D.GND, 148.2, 64.0), (D.GND, 148.2, 76.0), (D.GND, 148.2, 88.0), (D.GND, 117.0, 60.0), (D.GND, 117.0, 73.0),
    (D.GND, 132.0, 69.0), (D.GND, 111.0, 96.5),
    (D.GND, 124.5, 52.0), (D.GND, 139.0, 52.0),
]
BIG_VIAS = [(D.V6S, 145.0, 60.0), (D.V6S, 145.0, 61.7)]   # 6V（約 1 A）の表裏の乗り換え（径 1.0 mm、穴 0.5 mm を 2 本）
REFPOS = {"J2": (137.9, 59.2, 0),   # J2 は 1 番の右下（右は INS の縦の線）
          "U1": (115.6, 71.4, 0), "U2": (130.2, 72.0, 0),   # U1・U2 は上が XH になったので、モジュールの外形の中（線のない所。上はモジュールの LV・HV の文字）
          "U3": (115.0, 81.15, 0), "C1": (135.2, 81.55, 0), "F1": (135.2, 91.08, 0)}   # C1・F1 は寝かせた本体の外形の中
# J1 の周りの GND ベタを抜く範囲。右上（GND の 1・3・5 番のパッドの周り、x 106.3〜110.8・y 55.7〜63.4）だけは
# ベタを残し、1・3・5 番をベタでつなぐ（ほかのピンのパッドからは約 1 mm 離れる。裏のベタは J1 の上へ抜けて全体につながる）
NO_POUR_J1 = [(106.3, 55.7), (110.8, 55.7), (110.8, 94.3), (100.0, 94.3), (100.0, 63.4), (106.3, 63.4)]   # 左上（GND の 1・3・5 番の周り）だけ残す
OUTLINE = [(102, 50), (148, 50), (150, 52), (150, 98), (148, 100), (102, 100), (100, 98), (100, 52)]


def sym_uuids(sch_path):
    """回路図から 参照記号 -> シンボルの UUID（PCB の footprint の path にする）"""
    t = open(sch_path, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'\(symbol \(lib_id "[^"]+"\) \(at [^)]*\) \(unit 1\)[\s\S]*?\(uuid ([0-9a-f-]+)\)[\s\S]*?\(property "Reference" "([^"]+)"', t):
        out[m.group(2)] = m.group(1)
    return out


def load_fp(fpid):
    nick, name = fpid.split(":")
    path = os.path.join(PROJ, D.LIB + ".pretty") if nick == D.LIB else os.path.join(FP_DIR, nick + ".pretty")
    fp = pcbnew.FootprintLoad(path, name)
    if fp is None:
        raise RuntimeError("footprint not found: " + fpid)
    fp.SetFPID(pcbnew.LIB_ID(nick, name))
    return fp


def add_text(board, txt, x, y, layer, size=1.0, angle=0, mirror=False, thick=0.15):
    t = pcbnew.PCB_TEXT(board)
    t.SetText(txt)
    t.SetPosition(V(x, y))
    t.SetLayer(layer)
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
    t.SetTextThickness(MM(thick))
    t.SetTextAngleDegrees(angle)
    if mirror:
        t.SetMirrored(True)
    board.Add(t)
    return t


def main(proj):
    global PROJ
    PROJ = proj
    board = pcbnew.BOARD()
    board.SetCopperLayerCount(2)
    ds = board.GetDesignSettings()
    ds.SetBoardThickness(MM(1.6))
    ds.m_MinClearance = MM(0.2)
    ds.m_TrackMinWidth = MM(0.2)
    ds.m_ViasMinSize = MM(0.6)
    ds.m_MinThroughDrill = MM(0.3)
    ds.m_CopperEdgeClearance = MM(0.5)
    ds.m_HoleClearance = MM(0.25)
    ds.m_HoleToHoleMin = MM(0.25)
    nc = ds.m_NetSettings.m_DefaultNetClass
    nc.SetClearance(MM(0.2))
    nc.SetTrackWidth(MM(0.25))
    nc.SetViaDiameter(MM(0.6))
    nc.SetViaDrill(MM(0.3))
    tb = board.GetTitleBlock()
    tb.SetTitle(D.TITLE)
    tb.SetRevision(D.REV)
    tb.SetDate(D.DATE)
    tb.SetCompany("SR-Pattcon")
    tb.SetComment(0, "hardware/README.md (rev.59)")
    tb.SetComment(1, "Outline / M-Bus / holes: botanicfields KiCad-Template-M5Stack (CC0)")

    nets = {}
    for n in D.ALL_NETS:
        ni = pcbnew.NETINFO_ITEM(board, n)
        board.Add(ni)
        nets[n] = ni

    # 外形
    for i in range(len(OUTLINE)):
        (x1, y1), (x2, y2) = OUTLINE[i], OUTLINE[(i + 1) % len(OUTLINE)]
        s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_SEGMENT)
        s.SetStart(V(x1, y1))
        s.SetEnd(V(x2, y2))
        s.SetLayer(pcbnew.Edge_Cuts)
        s.SetWidth(MM(0.1))
        board.Add(s)

    # 部品
    uu = sym_uuids(os.path.join(proj, D.PROJECT + ".kicad_sch"))
    fps = {}
    for ref, (_, fpid, value, conn) in D.PARTS.items():
        fp = load_fp(fpid)
        x, y, a = PLACE[ref]
        fp.SetPosition(V(x, y))
        fp.SetOrientationDegrees(a)
        fp.SetReference(ref)
        fp.SetValue(value)
        if ref in uu:
            fp.SetPath(pcbnew.KIID_PATH("/" + uu[ref]))
        if hasattr(fp, "SetProperty"):
            fp.SetProperty("Sheetfile", D.PROJECT + ".kicad_sch")
            fp.SetProperty("Sheetname", "")
        for pad in fp.Pads():
            n = conn.get(pad.GetNumber())
            if n:
                pad.SetNet(nets[n])
                # 配線に囲まれる U1・U2 の GND と XH2（上の辺。両隣の XH1・XH3 から 5V・6V の線が下りる）はベタで直接つなぐ
                if ref in ("U1", "U2", "J2") and n == D.GND:
                    pad.SetZoneConnection(pcbnew.ZONE_CONNECTION_FULL)
                # MINI-360 の IN-（左上）は J1 のベタ抜きと ONS・HPWR の線に挟まれてスポークが 1 本しか取れないので、ベタで直接つなぐ
                if ref == "U3" and n == D.GND and pad.GetPosition().x < MM(113.0):
                    pad.SetZoneConnection(pcbnew.ZONE_CONNECTION_FULL)
                # J1 の GND（1・3・5 番）は、A001 の表面実装のパッドを手はんだで付けやすくするため、表裏の SMD パッドをサーマル（スポーク）で
                # 左上のベタにつなぐ。スルーホールは SMD パッドと重なっているのでベタには直接つながない（スポークが 2 本取れないため）
                if ref == "J1" and n == D.GND:
                    smd = pad.GetAttribute() == pcbnew.PAD_ATTRIB_SMD
                    pad.SetZoneConnection(pcbnew.ZONE_CONNECTION_THERMAL if smd else pcbnew.ZONE_CONNECTION_NONE)
        r, v = fp.Reference(), fp.Value()
        if ref in REFPOS:
            rx, ry, ra = REFPOS[ref]
            r.SetPosition(V(rx, ry))
            r.SetTextAngleDegrees(ra)
        elif ref.startswith("H"):
            r.SetVisible(False)
        v.SetVisible(False)
        board.Add(fp)
        fps[ref] = fp

    # 配線
    layer = {F: pcbnew.F_Cu, B: pcbnew.B_Cu}
    for net, ly, w, pts in ROUTES:
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            t = pcbnew.PCB_TRACK(board)
            t.SetStart(V(x1, y1))
            t.SetEnd(V(x2, y2))
            t.SetWidth(MM(w))
            t.SetLayer(layer[ly])
            t.SetNet(nets[net])
            board.Add(t)
    for net, x, y, w, d in [v + (0.6, 0.3) for v in VIAS] + [v + (1.0, 0.5) for v in BIG_VIAS]:
        v = pcbnew.PCB_VIA(board)
        v.SetPosition(V(x, y))
        v.SetViaType(pcbnew.VIATYPE_THROUGH)
        v.SetLayerPair(pcbnew.F_Cu, pcbnew.B_Cu)
        v.SetWidth(MM(w))
        v.SetDrill(MM(d))
        v.SetNet(nets[net])
        board.Add(v)

    # GND ベタ（表と裏）
    for ly in (pcbnew.F_Cu, pcbnew.B_Cu):
        z = pcbnew.ZONE(board)
        z.SetLayer(ly)
        z.SetNet(nets[D.GND])
        z.SetZoneName("GND_" + ("F" if ly == pcbnew.F_Cu else "B"))
        z.SetLocalClearance(MM(0.3))
        z.SetMinThickness(MM(0.25))
        z.SetPadConnection(pcbnew.ZONE_CONNECTION_THERMAL)
        z.SetThermalReliefGap(MM(0.5))
        z.SetThermalReliefSpokeWidth(MM(0.5))
        ol = pcbnew.SHAPE_POLY_SET()
        ol.NewOutline()
        for x, y in OUTLINE:
            ol.Append(MM(x), MM(y))
        z.SetOutline(ol)
        ol.thisown = 0   # ZONE が持つ（Python に消させない）
        board.Add(z)

    # J1（M5-Bus）の周りは GND ベタを抜く（A001 の SMD パッドを半田付けするときに GND とショートしないように）。
    # パッド（x 102.23〜109.77、y 56.72〜93.28）から約 1 mm。左は基板の辺まで。線は通してよい。
    # GND の 1・3・5 番（左の列の上）の周り（左上）だけはベタを残してつなぐ（NO_POUR_J1。rev.B までは右上）
    ko = pcbnew.ZONE(board)
    ko.SetIsRuleArea(True)
    ko.SetDoNotAllowCopperPour(True)
    ko.SetDoNotAllowTracks(False)
    ko.SetDoNotAllowVias(False)
    ko.SetDoNotAllowPads(False)
    ko.SetDoNotAllowFootprints(False)
    ls = pcbnew.LSET()
    ls.AddLayer(pcbnew.F_Cu)
    ls.AddLayer(pcbnew.B_Cu)
    ko.SetLayerSet(ls)
    ko.SetZoneName("NO_GND_POUR_J1")
    kp = pcbnew.SHAPE_POLY_SET()
    kp.NewOutline()
    for x, y in NO_POUR_J1:
        kp.Append(MM(x), MM(y))
    ko.SetOutline(kp)
    kp.thisown = 0
    board.Add(ko)

    # シルクの文字
    S, BS = pcbnew.F_SilkS, pcbnew.B_SilkS
    add_text(board, "IN", 118.6, 71.4, S)     # U1・U2 の役目（モジュールの外形の中。参照記号の右）
    add_text(board, "OUT", 133.8, 72.0, S)
    # M5-Bus（J1）のピン番号（表と裏）。奇数（左の列）は基板の左の辺と SMD パッドの間（x 100〜102.2）に各段
    # （ここにあった縦書きの M5-Bus は番号と重なるので外した）。偶数（右の列）はすぐ右に U1 と配線があって入らないので、
    # 上の端に 2、裏は下の端に 30（表の下は HPWR の線が通る）。同じ段の偶数は奇数 + 1
    for ly, mir in ((S, False), (BS, True)):
        for k in range(15):
            add_text(board, str(2 * k + 1), 101.1, 57.22 + 2.54 * k, ly, 0.8, 0, mir, 0.15)
        add_text(board, "2", 107.27, 55.3, ly, 0.8, 0, mir, 0.15)
    add_text(board, "30", 107.27, 94.6, BS, 0.8, 0, True, 0.15)
    # 右の辺（寝かせた C1・F1 の先と GND ビアの間、GND ベタの上）に縦書き。上に SR-Pattcon、その下に Powered by
    add_text(board, "SR-Pattcon IF rev.%s" % D.REV, 146.6, 65.0, S, 1.0, 90)
    add_text(board, "Powered by Cheeky-Smokey", 146.6, 83.6, S, 0.8, 90, False, 0.15)
    add_text(board, "1", 135.1, 57.4, S, 0.8)    # XH は上の辺で 1 番が右
    add_text(board, "8", 113.9, 57.4, S, 0.8)
    for i, name in enumerate(["5V", "GND", "6V", "ONP", "OCD", "ON1", "OPC", "INS"]):   # XH の各ピン（裏。パッドの上（辺の側）に 2 段。下は配線があるので使わない）
        add_text(board, name, 133.5 - 2.5 * i, 55.2 if i % 2 == 0 else 54.0, BS, 0.8, 0, True, 0.15)
    # 裏の説明: 裏から見て左の、部品も配線もない GND ベタに 90 度回して置く（裏から見て下から上へ読む向き。裏から見て左の行から読む）。
    # 各行の書き出し（裏から見て下の端）を y=94.0 にそろえ、行の間は 1.4 mm（1 行目は文字が大きいので 1.6 mm。括弧が隣の行に付かない間隔）。
    # 上の端は U2 の HV 列の下の段のパッド（y 76.2 まで）から 1 mm 以上、下の端は右下の取付穴（y 95.4〜）から 1 mm 以上離す。
    # 右の辺の GND ビア x=148.2 から 0.8 mm 以上離す。長い行（DIN-BASE(M132) の 2 行）は U2 の HV 列から遠い、1 行目の
    # すぐ後（x 145.0・143.6）に置き、U2 の HV 列に近い行は短い行にする（U2 のパッドの横まで届かない）
    NOTE_START = 94.0
    for x, txt, size in ((146.6, "SR-Pattcon IF rev.%s" % D.REV, 1.0), (145.0, "M5 / board / DIN-BASE(M132)", 0.8),
                         (143.6, "9V: HPWR from DIN-BASE(M132)", 0.8), (142.2, "U1 U2: AE-LCNV4-MOSFET", 0.8),
                         (140.8, "U3: DROK 200548 6.0V", 0.8), (139.4, "C1 100uF  F1 1.0A", 0.8),
                         (138.0, "XH3: 6V out (solenoid)", 0.8), (136.6, D.DATE, 0.8)):
        t = add_text(board, txt, x, 81.0, BS, size, 270, True, 0.15)
        t.Move(V(0, NOTE_START - t.GetEffectiveTextShape().BBox().GetBottom() / 1e6))   # 字の下の端（書き出し）をそろえる

    # シルク: 基板の辺から出る J2 のシルクは F.Fab に移す（参照記号の位置は部品を置くときに決めた）
    for item in fps["J2"].GraphicalItems():
        bb = item.GetBoundingBox()
        if item.GetLayer() == pcbnew.F_SilkS and (bb.GetTop() < MM(50.4) or      # 基板の上の辺から出る
                                                   (bb.GetLeft() > MM(132.5) and bb.GetRight() < MM(134.5) and bb.GetTop() > MM(58.5))):  # 1 番の三角（XH1 の 5V の線の上）
            item.SetLayer(pcbnew.F_Fab)

    path = os.path.join(proj, D.PROJECT + ".kicad_pcb")
    board.Save(path)
    # ベタは読み直してから塗る（作りたての BOARD で塗るとこの版の KiCad は落ちる）
    board = pcbnew.LoadBoard(path)
    board.BuildConnectivity()
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    n = add_stitching_vias(board)
    board.BuildConnectivity()
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    board.Save(path)
    print("pcb ok:", path, "(GND stitching vias added: %d)" % n)
    return board


STITCH_PITCH = 2.0     # 候補の格子（mm）
STITCH_MIN_GAP = 6.5   # ビアどうしの間隔の下限（mm。固定 8 個と合わせて全部で約 20 個）
STITCH_KEEP = 0.45     # ベタの縁からの余裕（mm。ビアの半径 0.3 + 0.15）
STITCH_PAD_GAP = 1.0   # パッドからの余裕（mm）


def add_stitching_vias(board):
    """表と裏の GND ベタが両方ある所に、GND のつなぎのビアを格子で足す（決まった順に選ぶので毎回同じ結果になる）。
    パッドの近く、シルクの文字・線の上、ほかのビアの近くには置かない。"""
    zones = {z.GetLayer(): z for z in board.Zones() if not z.GetIsRuleArea() and z.GetNetname() == D.GND}
    fills = []
    for ly in (pcbnew.F_Cu, pcbnew.B_Cu):
        f = zones[ly].GetFilledPolysList(ly).CloneDropTriangulation()
        f.Deflate(MM(STITCH_KEEP), 16)
        fills.append(f)
    pads = [p for fp in board.GetFootprints() for p in fp.Pads()]
    silk = []
    for item in list(board.GetDrawings()) + [g for fp in board.GetFootprints() for g in fp.GraphicalItems()] + \
            [fp.Reference() for fp in board.GetFootprints()] + [fp.Value() for fp in board.GetFootprints()]:
        if item.GetLayer() in (pcbnew.F_SilkS, pcbnew.B_SilkS) and (not hasattr(item, "IsVisible") or item.IsVisible()):
            silk.append(item)
    vias = [(v.GetPosition().x, v.GetPosition().y) for v in board.GetTracks() if v.GetClass() == "PCB_VIA"]
    gnd = board.FindNet(D.GND)
    added = 0
    y = 50.0 + STITCH_PITCH / 2
    while y < 100.0:
        x = 100.0 + STITCH_PITCH / 2
        while x < 150.0:
            pt = V(x, y)
            ok = all(f.Contains(pt) for f in fills)
            ok = ok and all((vx - pt.x) ** 2 + (vy - pt.y) ** 2 >= MM(STITCH_MIN_GAP) ** 2 for vx, vy in vias)
            ok = ok and not any(p.HitTest(pt, MM(STITCH_PAD_GAP)) for p in pads)
            if ok:
                for s in silk:
                    if s.GetClass() in ("PCB_TEXT", "FP_TEXT"):
                        bb = s.GetBoundingBox()
                        bb.Inflate(MM(0.5))
                        if bb.Contains(pt):
                            ok = False
                            break
                    elif s.HitTest(pt, MM(0.6)):
                        ok = False
                        break
            if ok:
                v = pcbnew.PCB_VIA(board)
                v.SetPosition(pt)
                v.SetViaType(pcbnew.VIATYPE_THROUGH)
                v.SetLayerPair(pcbnew.F_Cu, pcbnew.B_Cu)
                v.SetWidth(MM(0.6))
                v.SetDrill(MM(0.3))
                v.SetNet(gnd)
                board.Add(v)
                vias.append((pt.x, pt.y))
                added += 1
            x += STITCH_PITCH
        y += STITCH_PITCH
    return added


if __name__ == "__main__":
    main(sys.argv[1])
