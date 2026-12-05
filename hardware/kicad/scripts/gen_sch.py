"""回路図（SR-Pattcon-IF.kicad_sch）を作る。部品のピンの端にネットラベルを置く方式。

  python3 gen_sch.py <プロジェクトのフォルダ>
"""
import os
import re
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import srif_design as D  # noqa: E402

KSYM = "/usr/share/kicad/symbols"
F = "(effects (font (size 1.27 1.27)))"
FH = "(effects (font (size 1.27 1.27)) hide)"


def U():
    return str(uuid.uuid4())


def sexpr_block(src, start):
    d = 0
    for j in range(start, len(src)):
        if src[j] == '(':
            d += 1
        elif src[j] == ')':
            d -= 1
            if d == 0:
                return src[start:j + 1]
    raise ValueError("unbalanced")


def lib_symbol(lib_file, name, nick):
    src = open(lib_file, encoding='utf-8').read()
    i = src.index('(symbol "%s"' % name)
    b = sexpr_block(src, i)
    b = b.replace('(symbol "%s"' % name, '(symbol "%s:%s"' % (nick, name), 1)
    pins = {}
    for m in re.finditer(r'\(pin \w+ \w+ \(at ([-\d.]+) ([-\d.]+) (\d+)\) \(length [\d.]+\)[\s\S]*?\(number "([^"]+)"', b):
        pins[m.group(4)] = (float(m.group(1)), float(m.group(2)), int(m.group(3)))
    return b, pins


def main(out):
    root = U()
    libs = {
        "Connector_Generic:Conn_02x15_Odd_Even": lib_symbol(KSYM + "/Connector_Generic.kicad_sym", "Conn_02x15_Odd_Even", "Connector_Generic"),
        "Connector_Generic:Conn_01x08": lib_symbol(KSYM + "/Connector_Generic.kicad_sym", "Conn_01x08", "Connector_Generic"),
        "Mechanical:MountingHole": lib_symbol(KSYM + "/Mechanical.kicad_sym", "MountingHole", "Mechanical"),
        D.LIB + ":AE-LCNV4-MOSFET": lib_symbol(os.path.join(out, D.LIB + ".kicad_sym"), "AE-LCNV4-MOSFET", D.LIB),
        D.LIB + ":DROK_200548": lib_symbol(os.path.join(out, D.LIB + ".kicad_sym"), "DROK_200548", D.LIB),
        "Device:C_Polarized": lib_symbol(KSYM + "/Device.kicad_sym", "C_Polarized", "Device"),
        "Device:Polyfuse": lib_symbol(KSYM + "/Device.kicad_sym", "Polyfuse", "Device"),
    }
    place = {"J1": (76.2, 101.6), "U1": (170.18, 71.12), "U2": (170.18, 109.22), "U3": (170.18, 144.78), "C1": (139.7, 144.78),
             "F1": (220.98, 144.78), "J2": (251.46, 101.6)}
    for i, ref in enumerate(sorted(D.HOLES)):
        place[ref] = (25.4 + i * 20.32, 170.18)

    items, symbols = [], []
    for ref, (lib_id, fp, value, conn) in D.PARTS.items():
        X, Y = place[ref]
        _, pins = libs[lib_id]
        su = U()
        hole = ref.startswith("H")
        ry = Y - (21.59 if ref == "J1" else 11.43 if ref in ("J2",) else 10.16 if ref in ("U1", "U2") else 6.35)
        vy = Y + (21.59 if ref == "J1" else 13.97 if ref == "J2" else 10.16 if ref in ("U1", "U2") else 6.35)
        rx = vx = X
        if hole:
            ry, vy = Y - 3.81, Y + 3.81
        if ref.startswith("C"):   # コンデンサは縦向きなので、参照記号と値は左に置く
            rx, ry, vx, vy = X - 5.08, Y - 1.27, X - 7.62, Y + 1.27
        fr = fv = F
        if ref.startswith("F"):   # ポリスイッチも縦向き。ピンのラベルが上下の端から右へ出るので、参照記号と値は左に右寄せで置く
            rx, ry, vx, vy = X - 2.54, Y - 1.27, X - 2.54, Y + 1.27
            fr = fv = "(effects (font (size 1.27 1.27)) (justify right))"
        s = ['  (symbol (lib_id "%s") (at %g %g 0) (unit 1)\n    (in_bom %s) (on_board yes) (dnp no)\n    (uuid %s)\n'
             % (lib_id, X, Y, "no" if hole else "yes", su),
             '    (property "Reference" "%s" (at %g %g 0) %s)\n' % (ref, rx, ry, fr),
             '    (property "Value" "%s" (at %g %g 0) %s)\n' % (value, vx, vy, fv),
             '    (property "Footprint" "%s" (at %g %g 0) %s)\n' % (fp, X, Y, FH),
             '    (property "Datasheet" "~" (at %g %g 0) %s)\n' % (X, Y, FH)]
        for num in sorted(pins, key=lambda n: int(n)):
            s.append('    (pin "%s" (uuid %s))\n' % (num, U()))
        s.append('    (instances\n      (project "%s"\n        (path "/%s" (reference "%s") (unit 1))\n      )\n    )\n  )\n'
                 % (D.PROJECT, root, ref))
        symbols.append(''.join(s))
        # ピンの端にラベル、使わないピンには未接続の印
        for num, (px, py, ang) in pins.items():
            x, y = round(X + px, 2), round(Y - py, 2)
            net = conn.get(num)
            if net is None:
                items.append('  (no_connect (at %g %g) (uuid %s))\n' % (x, y, U()))
                continue
            la, just = (180, "right") if ang == 0 else (0, "left")
            items.append('  (label "%s" (at %g %g %d) (fields_autoplaced)\n    (effects (font (size 1.27 1.27)) (justify %s bottom))\n    (uuid %s)\n  )\n'
                         % (net, x, y, la, just, U()))
            note = (D.MBUS_NOTE if ref == "J1" else D.XH_NOTE if ref == "J2" else {}).get(num)
            if note and net != D.GND:
                tx = x - 10.16 if ang == 0 else x + 10.16
                items.append('  (text "%s" (at %g %g 0)\n    (effects (font (size 1.27 1.27)) (justify %s bottom))\n    (uuid %s)\n  )\n'
                             % (note, tx, y, "right" if ang == 0 else "left", U()))

    notes = [
        (20.32, 20.32, "SR-Pattcon interface board: M5Stack module (stacks between the M5 core and the StackChan body / bottom)."),
        (20.32, 25.4, "Level shifters: Akizuki AE-LCNV4-MOSFET x2 (BSS138, 10k pull-ups on LV and HV). U1 = 4 inputs, U2 = 1 output."),
        (20.32, 30.48, "Power: M5 base M5STACK-M132 (Base DIN, AC adapter 9V) gives HPWR 9V on M5-Bus 25/27/29 and +5V on M5-Bus 28. +5V -> XH1 and HV. +3V3 from M5-Bus 12."),
        (195.58, 152.4, "U3 DROK 200548: keep pad A (adjustable) and set 6.0V with the trimmer. No 6V fixed option."),
        (195.58, 156.21, "EN not used: keep pad B bridged (factory default, always on)."),
        (195.58, 160.02, "Measure 6.0V at OUT+ before connecting the carriage. F1: hold 1.0A (trip ~2A), radial leads P5.08."),
        (20.32, 35.56, "XH3: 6.0V out for the selector solenoids (DIN 6): HPWR -> C1 + U3 DROK 200548 (6.0V) -> F1 polyswitch 1.0A -> XH3. Not a 9V input any more."),
        (20.32, 40.64, "Firmware: IN_PULL_ENABLE = false (no internal pulls). Carriage check: ICD and IPC both L (rev.58)."),
    ]
    for x, y, t in notes:
        items.append('  (text "%s" (at %g %g 0)\n    (effects (font (size 1.27 1.27)) (justify left bottom))\n    (uuid %s)\n  )\n' % (t, x, y, U()))

    lib_txt = ''.join('    ' + b.replace('\n', '\n    ') + '\n' for b, _ in libs.values())
    sch = ['(kicad_sch (version 20230121) (generator eeschema)\n\n  (uuid %s)\n\n  (paper "A4")\n\n' % root,
           '  (title_block\n    (title "%s")\n    (date "%s")\n    (rev "%s")\n    (company "SR-Pattcon")\n'
           '    (comment 1 "hardware/README.md (rev.59)")\n    (comment 2 "Outline / M-Bus / holes: botanicfields KiCad-Template-M5Stack (CC0)")\n  )\n\n'
           % (D.TITLE, D.DATE, D.REV),
           '  (lib_symbols\n', lib_txt, '  )\n\n']
    sch += items
    sch += symbols
    sch.append('\n  (sheet_instances\n    (path "/" (page "1"))\n  )\n)\n')
    open(os.path.join(out, D.PROJECT + ".kicad_sch"), 'w', encoding='utf-8').write(''.join(sch))
    print("sch ok:", len(symbols), "symbols")


if __name__ == "__main__":
    main(sys.argv[1])
