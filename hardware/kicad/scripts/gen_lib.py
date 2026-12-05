"""プロジェクトのシンボル（SR-Pattcon-IF.kicad_sym）とフットプリント（SR-Pattcon-IF.pretty）を作る。

  python3 gen_lib.py <プロジェクトのフォルダ>
"""
import os
import sys

FONT = "(effects (font (size 1.27 1.27)))"
FONT_HIDE = "(effects (font (size 1.27 1.27)) hide)"


def pin(num, name, x, y, ang):
    return ('      (pin passive line (at %g %g %d) (length 2.54)\n'
            '        (name "%s" %s)\n        (number "%s" %s)\n      )\n' % (x, y, ang, name, FONT, num, FONT))


def symbol(name, ref, value, desc, half_w, half_h, left, right, fp):
    """left / right: [(番号, 名前), ...] を上から。ピンの間隔 2.54"""
    s = ['  (symbol "%s" (pin_names (offset 1.016)) (in_bom yes) (on_board yes)\n' % name,
         '    (property "Reference" "%s" (at 0 %g 0) %s)\n' % (ref, half_h + 1.27, FONT),
         '    (property "Value" "%s" (at 0 %g 0) %s)\n' % (value, -half_h - 1.27, FONT),
         '    (property "Footprint" "%s" (at 0 0 0) %s)\n' % (fp, FONT_HIDE),
         '    (property "Datasheet" "~" (at 0 0 0) %s)\n' % FONT_HIDE,
         '    (property "ki_description" "%s" (at 0 0 0) %s)\n' % (desc, FONT_HIDE),
         '    (symbol "%s_0_1"\n' % name,
         '      (rectangle (start %g %g) (end %g %g) (stroke (width 0.254) (type default)) (fill (type background)))\n'
         % (-half_w, half_h, half_w, -half_h),
         '    )\n',
         '    (symbol "%s_1_1"\n' % name]
    n = max(len(left), len(right))
    top = (n - 1) * 1.27
    for i, (num, nm) in enumerate(left):
        s.append(pin(num, nm, -half_w - 2.54, round(top - i * 2.54, 3), 0))
    for i, (num, nm) in enumerate(right):
        s.append(pin(num, nm, half_w + 2.54, round(top - i * 2.54, 3), 180))
    s.append('    )\n  )\n')
    return ''.join(s)


def write_symbols(path, lib):
    lcnv_l = [("9", "LV"), ("12", "LV1"), ("11", "LV2"), ("8", "LV3"), ("7", "LV4"), ("10", "GND")]
    lcnv_r = [("4", "HV"), ("1", "HV1"), ("2", "HV2"), ("5", "HV3"), ("6", "HV4"), ("3", "GND")]
    txt = ['(kicad_symbol_lib (version 20220914) (generator kicad_symbol_editor)\n',
           symbol("AE-LCNV4-MOSFET", "U", "AE-LCNV4-MOSFET",
                  "Akizuki AE-LCNV4-MOSFET 4ch bidirectional level shifter (BSS138, 10k pull-ups on LV and HV)",
                  7.62, 7.62, lcnv_l, lcnv_r, lib + ":AE-LCNV4-MOSFET"),
           symbol("DROK_200548", "U", "DROK_200548",
                  "Buck module: DROK 200548 (19.5x14mm, IN 4.5-20V, OUT 1-16V adj., 2A cont.) or MINI-360 (17x11mm, IN 4.75-23V, "
                  "OUT 1-17V adj., 1.8A cont.; no EN pin)",
                  7.62, 3.81, [("2", "IN+"), ("3", "IN-"), ("1", "EN")], [("5", "OUT+"), ("4", "OUT-")],
                  lib + ":DROK_200548_MINI360"),
           ')\n']
    open(path, 'w', encoding='utf-8').write(''.join(txt))


# ---- フットプリント ------------------------------------------------------------------
def fp_head(name, descr, tags, ref_y, val_y):
    return ('(footprint "%s" (version 20221018) (generator pcbnew)\n  (layer "F.Cu")\n'
            '  (descr "%s")\n  (tags "%s")\n  (attr through_hole)\n'
            '  (fp_text reference "REF**" (at 0 %g) (layer "F.SilkS")\n'
            '    (effects (font (size 1 1) (thickness 0.15)))\n  )\n'
            '  (fp_text value "%s" (at 0 %g) (layer "F.Fab")\n'
            '    (effects (font (size 1 1) (thickness 0.15)))\n  )\n' % (name, descr, tags, ref_y, name, val_y))


def fp_text(txt, x, y, layer, size=1.0, thick=0.15):
    return ('  (fp_text user "%s" (at %g %g) (layer "%s")\n'
            '    (effects (font (size %g %g) (thickness %g)))\n  )\n' % (txt, x, y, layer, size, size, thick))


def fp_text_rot(txt, x, y, ang, layer, size=1.0, thick=0.15):
    return ('  (fp_text user "%s" (at %g %g %g) (layer "%s")\n'
            '    (effects (font (size %g %g) (thickness %g)))\n  )\n' % (txt, x, y, ang, layer, size, size, thick))


def fp_line(x1, y1, x2, y2, layer, w):
    return '  (fp_line (start %g %g) (end %g %g) (stroke (width %g) (type solid)) (layer "%s"))\n' % (x1, y1, x2, y2, w, layer)


def fp_rect(x1, y1, x2, y2, layer, w):
    return ('  (fp_rect (start %g %g) (end %g %g) (stroke (width %g) (type solid)) (fill none) (layer "%s"))\n'
            % (x1, y1, x2, y2, w, layer))


def fp_circle(r, layer, w):
    return '  (fp_circle (center 0 0) (end %g 0) (stroke (width %g) (type solid)) (fill none) (layer "%s"))\n' % (r, w, layer)


def tht(num, x, y, shape="circle", size=1.7, drill=1.0):
    return ('  (pad "%s" thru_hole %s (at %g %g) (size %g %g) (drill %g) (layers "*.Cu" "*.Mask"))\n'
            % (num, shape, x, y, size, size, drill))


def write_lcnv(path):
    """AE-LCNV4-MOSFET: 基板 14 x 17 mm、2 列 x 6 ピン、列の間隔 10.16 mm、ピッチ 2.54 mm（説明書 Ver.2026-08-19 の基板図）。
    説明書の基板図（シルク面）は左の列が HV（上から HV1・HV2・GND・HV・HV3・HV4 = 1〜6）、右の列が LV
    （上から LV1・LV2・GND・LV・LV3・LV4 = 12〜7）。この基板では LV 列を M5-Bus 側（左）にしたいので、
    モジュールをシルク面を上にしたまま 180 度回して付ける（文字が逆さま、HV1 の角パッドが右下）。
    その向きで、左の列（LV）は上から LV4・LV3・LV・GND・LV2・LV1、右の列（HV）は上から HV4・HV3・HV・GND・HV2・HV1。
    原点は基板の中心。"""
    s = [fp_head("AE-LCNV4-MOSFET",
                 "Akizuki AE-LCNV4-MOSFET (BSS138) 4ch level shifter, 14x17mm, 2x6 pins 2.54mm, rows 10.16mm apart; "
                 "mounted silk-up rotated 180 deg (HV1 square pad bottom-right, LV column on the left)",
                 "level shifter BSS138 Akizuki module", -9.7, 9.7)]
    s.append(fp_rect(-7, -8.5, 7, 8.5, "F.SilkS", 0.12))
    s.append(fp_rect(-7, -8.5, 7, 8.5, "F.Fab", 0.1))
    s.append(fp_rect(-7.1, -8.6, 7.1, 8.6, "F.CrtYd", 0.05))   # 余白 0.1 mm（J1 の SMD パッドの横に置くため）
    s.append(fp_text("LV", -3.0, -5.08, "F.SilkS"))   # 中を通る配線（3V3・5V・OPC）を避けた高さ
    s.append(fp_text("HV", 3.0, -5.08, "F.SilkS"))
    left = [("7", "LV4"), ("8", "LV3"), ("9", "LV"), ("10", "GND"), ("11", "LV2"), ("12", "LV1")]
    right = [("6", "HV4"), ("5", "HV3"), ("4", "HV"), ("3", "GND"), ("2", "HV2"), ("1", "HV1")]
    for k in range(6):
        y = round(-6.35 + k * 2.54, 3)
        s.append(tht(left[k][0], -5.08, y))
        s.append(tht(right[k][0], 5.08, y, "rect" if right[k][0] == "1" else "circle"))
        s.append(fp_text(left[k][1], -2.6, y, "F.Fab", 0.6, 0.09))
        s.append(fp_text(right[k][1], 2.6, y, "F.Fab", 0.6, 0.09))
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


# MINI-360（DSN-MINI-360）の 4 つの穴。DROK 200548 の原点（中心）から見た位置（mm）。間隔は 15.24 x 9.144 mm
# （公開されている KiCad のフットプリント 7 種で 15.24〜15.5 x 9.0〜9.5 mm。多いのは 15.24 x 9.144）。
# 部品面を上にして IN を左に置くと、+（IN+・OUT+）が下の辺、-（IN-・OUT-）が上の辺に並ぶ（7 種とも同じ向き）。
# 番号は DROK のピンと同じネットの番号にそろえる（2 IN+、3 IN-、4 OUT-、5 OUT+）。
MINI360 = (("3", -8.92, -5.45), ("2", -8.92, 3.694), ("4", 6.32, -5.45), ("5", 6.32, 3.694))


def write_drok(path):
    """DROK 200548（19.5 x 14 mm）と MINI-360（17 x 11 mm）の共用パターン（どちらか 1 つを付ける）。原点は DROK の中心。
    - DROK 200548: 5 ピン 1 列（2.54 mm）を部品面から見て右の辺に持つ。上から EN・IN+・IN-・OUT-・OUT+。
      ピンの列は右の辺から 1.27 mm と見込んだ（品物で確かめる。ずれても配線には効かない）。
      部品面を上にして、ピンヘッダで浮かせて付ける（裏の固定電圧の切替パッドが基板のビアに触れないように）。
    - MINI-360: 四隅の 4 つの穴（MINI360）。部品面を上にして IN を左、+ を下にして、ピンヘッダか線で付ける。
      穴の間隔が品物で少し違うので、穴は 1.0 mm（パッド 1.8 mm）にして余裕を持たせる。
    シルク: DROK の外形の左の辺は MINI-360 の左の 2 つのパッドの所で切る。MINI-360 のピン名は、左の 2 つの右に縦書きで「+IN-」、
    右の 2 つの間に縦書きで「+OUT-」（下から読む。+ が下のパッド）。"""
    xp = round(19.5 / 2 - 1.27, 2)
    s = [fp_head("DROK_200548_MINI360",
                 "Buck module footprint: DROK 200548 (19.5x14mm, 5 pins 2.54mm on the right edge: EN IN+ IN- OUT- OUT+) "
                 "or MINI-360 (17x11mm, 4 corner holes 15.24x9.144mm, IN on the left, + on the bottom edge)",
                 "DROK 200548 MINI-360 DSN-MINI-360 buck DC-DC module", -8.0, 8.0)]
    s.append(fp_rect(-9.75, -7.0, 9.75, 7.0, "F.Fab", 0.1))
    s.append(fp_rect(-9.8, -6.38, 7.2, 4.62, "F.Fab", 0.1))         # MINI-360 の基板（17 x 11 mm）
    s.append(fp_rect(-9.85, -7.1, 9.85, 7.1, "F.CrtYd", 0.05))
    # DROK の外形（左の辺は MINI-360 の左のパッド（y -6.35〜-4.55、2.79〜4.59）の所を抜く）
    for x1, y1, x2, y2 in ((-9.75, -7.0, 9.75, -7.0), (9.75, -7.0, 9.75, 7.0), (9.75, 7.0, -9.75, 7.0),
                           (-9.75, 7.0, -9.75, 4.85), (-9.75, 2.55, -9.75, -4.3), (-9.75, -6.6, -9.75, -7.0)):
        s.append(fp_line(x1, y1, x2, y2, "F.SilkS", 0.12))
    for i, (num, name) in enumerate((("1", "EN"), ("2", "IN+"), ("3", "IN-"), ("4", "OUT-"), ("5", "OUT+"))):
        y = round(-5.08 + 2.54 * i, 2)
        s.append(tht(num, xp, y, "rect" if i == 0 else "circle", 1.7, 1.0))
        s.append(fp_text(name, 3.3, y, "F.SilkS", 0.8, 0.12))   # MINI-360 の右のパッドに掛からないよう左へ寄せる
    for num, x, y in MINI360:
        s.append(tht(num, x, y, "circle", 1.8, 1.0))
    s.append(fp_text("DROK 200548", -1.92, -1.3, "F.SilkS", 0.9, 0.14))
    s.append(fp_text("SET 6.0V", -2.22, 0.6, "F.SilkS", 0.8, 0.12))   # 可変のまま半固定抵抗で 6.0 V（rev.59。それまでは 5 V 固定）
    s.append(fp_text("MINI-360", -3.32, 5.8, "F.SilkS", 0.8, 0.12))
    s.append(fp_text_rot("+IN-", -7.72, -0.1, 90, "F.SilkS", 0.8, 0.12))
    s.append(fp_text_rot("+OUT-", 6.32, -0.1, 90, "F.SilkS", 0.8, 0.12))
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


def write_mbus(path):
    """M5-Bus 2 x 15（2.54 mm）の共用パターン。原点はコネクタの中心。1 番は左上（x=-1.27）、奇数が左列、偶数が右列。
    部品面（表）から見た M5Stack のモジュール基板の並び（M5Stack Proto 基板 1322 V1.1 の部品面のシルクで確認。左の辺に置いたとき、
    外側の列が 1・3・5 番 GND …、内側の列が 2 番 G35・4 番 G36・6 番 EN … 30 番 BAT）。rev.C で直した（rev.B までは奇数が右列で、列が逆だった）。
      - スルーホール（1.7 / 1.0 mm）: Bus Socket DIP 13.2（A089）などのスルーホールのソケット
      - 表と裏の SMD パッド（3.0 x 1.0 mm、ピンの中心から外へ 2.5 mm）: Bus Socket（A001）の表メス（A001-D）・裏オス（A001-C）
      - 位置決めの穴（NPTH 1.1 mm）4 つ: A001 のガイドポスト（メス 0.9 mm、オス 1.0 mm）
    寸法は botanicfields KiCad-Template-M5Stack（CC0）の BF@M5Stack_MBUS に合わせた（穴だけ 1.0 → 1.1 mm）。"""
    s = [fp_head("M5Bus_A001_SMD_A089_THT",
                 "M5-Bus 2x15 2.54mm: THT (Bus Socket DIP 13.2, A089) or SMD on both sides (Bus Socket A001: female top, male bottom); "
                 "geometry from botanicfields KiCad-Template-M5Stack (CC0)",
                 "M5Stack M5-Bus MBUS A001 A089", -20.2, 20.2)]
    s[0] = s[0].replace('(layer "F.SilkS")\n    (effects', '(layer "F.Fab")\n    (effects', 1)   # 参照記号はシルクに出さない
    s.append(fp_rect(-2.54, -19.05, 2.54, 19.05, "F.Fab", 0.1))
    s.append(fp_rect(-3.8, -19.3, 3.8, 19.3, "F.CrtYd", 0.05))
    s.append(fp_line(-3.6, -18.9, -1.0, -18.9, "F.SilkS", 0.12))   # 1 番の印（左上）
    s.append(fp_line(-3.6, 18.9, 3.6, 18.9, "F.SilkS", 0.12))
    for n in range(1, 31):
        r = (n - 1) // 2
        x = -1.27 if n % 2 else 1.27                  # 奇数が左列、偶数が右列
        y = round(-17.78 + 2.54 * r, 2)
        sx = round(x + (-1.0 if n % 2 else 1.0), 2)   # 外へ 2.5 mm、内へ 0.5 mm
        s.append(tht(str(n), x, y, "circle", 1.7, 1.0))
        for ly in ("F", "B"):
            s.append('  (pad "%d" smd rect (at %g %g) (size 3 1) (layers "%s.Cu" "%s.Mask"))\n' % (n, sx, y, ly, ly))
    for y in (-16.51, -13.97, 13.97, 16.51):
        s.append('  (pad "" np_thru_hole circle (at 0 %g) (size 1.1 1.1) (drill 1.1) (layers "*.Cu" "*.Mask"))\n' % y)
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


def write_cp(path):
    """電解コンデンサ φ6.3、リード間隔 2.5 mm、寝かせて付ける版（rev.B）。リードは縦に並べ（1 番 = + が原点、2 番 = - が 2.5 mm 上）、
    本体は右（+x）へ寝かせる。シルクとコートヤードは寝かせた本体（直径 6.3 mm・長さ 11.5 mm まで）の外形。
    + の印は本体の外形の中、1 番の側に描く。"""
    yc = -1.25                      # 本体の中心（2 本のリードの中点）
    x0, x1 = 0.9, 12.5              # 本体の左端（リードを曲げる所）と右端
    r = 3.15
    s = [fp_head("CP_Radial_D6.3mm_P2.50mm_LayDown",
                 "Electrolytic capacitor D6.3mm P2.50mm, leads in a vertical row, body laid flat to the right (up to 11.5mm long)",
                 "CP electrolytic radial laydown", yc, yc + r + 1.2)]
    s.append(fp_rect(x0, yc - r, x1, yc + r, "F.SilkS", 0.12))
    s.append(fp_rect(x0, yc - r, x1, yc + r, "F.Fab", 0.1))
    s.append(fp_rect(-1.0, yc - r - 0.2, x1 + 0.2, yc + r + 0.2, "F.CrtYd", 0.05))
    s.append(fp_line(1.6, 1.1, 2.6, 1.1, "F.SilkS", 0.12))     # + の印（1 番の側）
    s.append(fp_line(2.1, 0.6, 2.1, 1.6, "F.SilkS", 0.12))
    s.append(tht("1", 0, 0, "rect", 1.6, 0.8))
    s.append(tht("2", 0, -2.5, "circle", 1.6, 0.8))
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


def write_ptc(path):
    """ポリスイッチ（PTC リセッタブルヒューズ）のラジアルリード品を寝かせて付ける版（rev.B）。リード間隔 5.08 mm
    （5.0〜5.1 mm の品が入る）、穴 1.0 mm。リードは縦に並べ（1 番が上、2 番が下。原点は 2 本の穴の中点）、本体は右（+x）へ寝かせる。
    シルクとコートヤードは C1（CP_Radial_D6.3mm_P2.50mm_LayDown）の寝かせた本体と同じ大きさ（6.3 x 11.6 mm）にする。"""
    x0, x1, hw = 1.0, 12.6, 3.15   # 大きさは C1 と同じ 11.6 x 6.3 mm。パッドが C1 より大きい（1.8 mm）ので左端だけ 0.1 mm 右へ
    s = [fp_head("PTC_Radial_P5.08mm_W7.4mm_LayDown",
                 "PTC resettable fuse (polyswitch), radial leads pitch 5.08mm in a vertical row, body laid flat to the right (outline same as C1: 6.3 x 11.6mm)",
                 "polyswitch PTC resettable fuse radial laydown", 0, hw + 1.2)]
    s.append(fp_rect(x0, -hw, x1, hw, "F.SilkS", 0.12))
    s.append(fp_rect(x0, -hw, x1, hw, "F.Fab", 0.1))
    s.append(fp_rect(-1.0, -3.65, x1 + 0.2, 3.65, "F.CrtYd", 0.05))   # パッド（y ±3.44）を含める。左は U3 のコートヤードに掛からない -1.0
    s.append(tht("1", 0, -2.54, "circle", 1.8, 1.0))
    s.append(tht("2", 0, 2.54, "circle", 1.8, 1.0))
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


def write_hole(path, size):
    """取付穴（NPTH）。部品の配置を穴から離して決めるので、courtyard は持たせない。F.Fab にねじの頭の大きさを描く。"""
    d, head = (3.2, 5.5) if size == "M3" else (2.2, 4.0)
    name = "MountingHole_%s_NPTH" % size
    s = [fp_head(name, "Mounting hole %s, NPTH %.1fmm, no courtyard (screw head %.1fmm on F.Fab)" % (size, d, head),
                 "mounting hole M5Stack", -head / 2 - 1.2, head / 2 + 1.2)]
    s[0] = s[0].replace('(attr through_hole)', '(attr exclude_from_pos_files exclude_from_bom)')
    s[0] = s[0].replace('(layer "F.SilkS")\n    (effects', '(layer "F.Fab")\n    (effects', 1)
    s.append(fp_circle(head / 2, "F.Fab", 0.1))
    s.append('  (pad "" np_thru_hole circle (at 0 0) (size %g %g) (drill %g) (layers "*.Cu" "*.Mask"))\n' % (d, d, d))
    s.append(')\n')
    open(path, 'w', encoding='utf-8').write(''.join(s))


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import srif_design as D
    out = sys.argv[1]
    pretty = os.path.join(out, D.LIB + ".pretty")
    os.makedirs(pretty, exist_ok=True)
    write_symbols(os.path.join(out, D.LIB + ".kicad_sym"), D.LIB)
    write_lcnv(os.path.join(pretty, "AE-LCNV4-MOSFET.kicad_mod"))
    write_drok(os.path.join(pretty, "DROK_200548_MINI360.kicad_mod"))
    write_cp(os.path.join(pretty, "CP_Radial_D6.3mm_P2.50mm_LayDown.kicad_mod"))
    write_ptc(os.path.join(pretty, "PTC_Radial_P5.08mm_W7.4mm_LayDown.kicad_mod"))
    write_mbus(os.path.join(pretty, "M5Bus_A001_SMD_A089_THT.kicad_mod"))
    write_hole(os.path.join(pretty, "MountingHole_M3_NPTH.kicad_mod"), "M3")
    write_hole(os.path.join(pretty, "MountingHole_M2_NPTH.kicad_mod"), "M2")
    open(os.path.join(out, "sym-lib-table"), 'w').write(
        '(sym_lib_table\n  (version 7)\n  (lib (name "%s")(type "KiCad")(uri "${KIPRJMOD}/%s.kicad_sym")(options "")(descr "SR-Pattcon project symbols"))\n)\n'
        % (D.LIB, D.LIB))
    open(os.path.join(out, "fp-lib-table"), 'w').write(
        '(fp_lib_table\n  (version 7)\n  (lib (name "%s")(type "KiCad")(uri "${KIPRJMOD}/%s.pretty")(options "")(descr "SR-Pattcon project footprints"))\n)\n'
        % (D.LIB, D.LIB))
    print("lib ok")
