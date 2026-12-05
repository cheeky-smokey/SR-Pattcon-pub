"""SR-Pattcon インタフェース基板（M5Stack モジュール型）の設計データ。

回路図（gen_sch.py）と PCB（gen_pcb.py）の両方がこのファイルの部品・ネット・座標を使う。
仕様は hardware/README.md（rev.59）:
  - レベル変換は秋月 AE-LCNV4-MOSFET（BSS138）× 2。U1 = 入力 4 本、U2 = 出力 1 本
  - 電源は M5 のベース M5STACK-M132（Base DIN）から M5-Bus で受ける。AC アダプターの 9 V は M132 の DC 入力から
    M5-Bus の HPWR（25・27・29 番）に、M132 が作る 5 V は 28 番に出る
  - 5 V（28 番）はキャリッジの Vcc（XH1）と U1・U2 の HV へ。この基板では 5 V を作らない
  - DC-DC は DROK 200548（同期整流の降圧モジュール。可変のまま 6.0 V に合わせる、連続 2 A）と入力の C1（100 µF）。
    同じ場所に MINI-360（DSN-MINI-360、連続 1.8 A、6.0 V に合わせる）も付けられる共用パターン（どちらか 1 つ）
    HPWR（9 V）から選針ソレノイドの 6.0 V を作り、ポリスイッチ F1（保持電流 1.0 A、ラジアルリードのスルーホール。6V の線は約 1 A）を通して XH3 へ出す
  - キャリッジへは JST XH 8 ピン（基板の上の辺。差し込み口から見て左から 1〜8、部品面から見ると 1 番が右）。XH3 は 6.0 V の出力（rev.58 までの 9 V 入力ではない）
基板の外形・M-Bus・取付穴の位置は botanicfields/KiCad-Template-M5Stack（CC0）に合わせた。
"""

PROJECT = "SR-Pattcon-IF"
LIB = "SR-Pattcon-IF"          # プロジェクトのシンボル・フットプリントのライブラリ名
TITLE = "SR-Pattcon interface board (M5Stack module)"
REV = "C"   # rev.C（rev.60）: M5-Bus（J1）の向きを直した
DATE = "2026-11-19"

# ---- ネット ----------------------------------------------------------------
GND, V33, V5 = "GND", "+3V3", "+5V"
HPWR = "HPWR"      # 9 V（M132 の DC 入力。M5-Bus 25・27・29 番）
V6 = "+6V"         # U3 の出力（6.0 V）
V6S = "+6V_SOL"    # F1 の後ろ → XH3（選針ソレノイド）

# ---- 部品: 参照記号 -> (シンボル, フットプリント, 値, {ピン番号: ネット}) ----------
# M5-Bus（J1）のピン番号は M5Stack の M5-Bus の番号（左列が奇数、右列が偶数）
MBUS = {
    "1": GND, "3": GND, "5": GND,
    "4": "IN1",    # Core2 G36 / CoreS3 G8   カーソル
    "10": "ICD",   # Core2 G26 / CoreS3 G9   キャリッジ方向
    "12": V33,     # 3V3
    "15": "INP",   # Core2 G13 / CoreS3 G18  針パルス
    "16": "ONS",   # Core2 G14 / CoreS3 G17  選針（出力）
    "20": "IPC",   # Core2 G33 / CoreS3 G1   ポイントカム（選針区間）
    "25": HPWR, "27": HPWR, "29": HPWR,   # HPWR: M132 の DC 入力（9 V）
    "28": V5,      # 5V（M132 が作る。この基板は受けるだけ）
}
MBUS_NOTE = {   # 回路図に添える GPIO（Core2 / CoreS3）
    "4": "Core2 G36 / CoreS3 G8", "10": "Core2 G26 / CoreS3 G9", "15": "Core2 G13 / CoreS3 G18",
    "16": "Core2 G14 / CoreS3 G17", "20": "Core2 G33 / CoreS3 G1", "28": "5V from M132 base (in)",
    "25": "HPWR 9V from M132 (in)", "27": "HPWR 9V from M132 (in)", "29": "HPWR 9V from M132 (in)",
}
XH = {"1": V5, "2": GND, "3": V6S, "4": "ONP", "5": "OCD", "6": "ON1", "7": "OPC", "8": "INS"}
XH_NOTE = {"1": "5V (M-Bus 28)", "3": "6.0V out (solenoids, via F1)", "4": "needle pulse", "5": "direction",
           "6": "cursor", "7": "point cam", "8": "needle select"}

# AE-LCNV4-MOSFET のピン番号（秋月の説明書 Ver.2026-08-19 の回路図・基板図）:
#   HV 側 1 = HV1, 2 = HV2, 3 = GND, 4 = HV, 5 = HV3, 6 = HV4（シルク面で左の列、上から）
#   LV 側 12 = LV1, 11 = LV2, 10 = GND, 9 = LV, 8 = LV3, 7 = LV4（シルク面で右の列、上から）
LCNV_PIN = {"HV1": "1", "HV2": "2", "GND_H": "3", "HV": "4", "HV3": "5", "HV4": "6",
            "LV4": "7", "LV3": "8", "LV": "9", "GND_L": "10", "LV2": "11", "LV1": "12"}
U1 = {  # 入力 4 本（キャリッジ → M5）。チャネル 1〜4 は XH4〜7 の順（rev.61）
    LCNV_PIN["LV"]: V33, LCNV_PIN["HV"]: V5, LCNV_PIN["GND_L"]: GND, LCNV_PIN["GND_H"]: GND,
    LCNV_PIN["LV1"]: "INP", LCNV_PIN["HV1"]: "ONP",   # XH4
    LCNV_PIN["LV2"]: "ICD", LCNV_PIN["HV2"]: "OCD",   # XH5
    LCNV_PIN["LV3"]: "IN1", LCNV_PIN["HV3"]: "ON1",   # XH6
    LCNV_PIN["LV4"]: "IPC", LCNV_PIN["HV4"]: "OPC",   # XH7
}
U2 = {  # 出力 1 本（M5 → キャリッジ）。LV2〜LV4・HV2〜HV4 は使わない
    LCNV_PIN["LV"]: V33, LCNV_PIN["HV"]: V5, LCNV_PIN["GND_L"]: GND, LCNV_PIN["GND_H"]: GND,
    LCNV_PIN["LV1"]: "ONS", LCNV_PIN["HV1"]: "INS",
}
U3 = {"2": HPWR, "3": GND, "4": GND, "5": V6}  # DROK 200548: 1 EN（使わない）2 IN+ 3 IN- 4 OUT- 5 OUT+（MINI-360 も同じ番号）
C1 = {"1": HPWR, "2": GND}                     # U3 の入力の電解コンデンサ（100 µF 25 V。DROK の説明書の推奨）
F1 = {"1": V6, "2": V6S}                       # ポリスイッチ（保持電流 1.0 A・トリップ 2 A 程度、ラジアルリード、リード間隔 5.08 mm。2026-11-19 までは 0.8 A）。U3 の 6.0 V → XH3

PARTS = {
    "J1": ("Connector_Generic:Conn_02x15_Odd_Even", LIB + ":M5Bus_A001_SMD_A089_THT",
           "M5-Bus: A001 SMD (top F + bottom M) or A089 THT", MBUS),
    "J2": ("Connector_Generic:Conn_01x08", "Connector_JST:JST_XH_S8B-XH-A_1x08_P2.50mm_Horizontal",
           "S8B-XH-A (XH side 8P)", XH),
    "U1": (LIB + ":AE-LCNV4-MOSFET", LIB + ":AE-LCNV4-MOSFET", "AE-LCNV4-MOSFET (inputs)", U1),
    "U2": (LIB + ":AE-LCNV4-MOSFET", LIB + ":AE-LCNV4-MOSFET", "AE-LCNV4-MOSFET (output)", U2),
    "U3": (LIB + ":DROK_200548", LIB + ":DROK_200548_MINI360", "DROK 200548 or MINI-360 buck (adj. 6.0V)", U3),
    "C1": ("Device:C_Polarized", LIB + ":CP_Radial_D6.3mm_P2.50mm_LayDown", "100uF 25V", C1),
    "F1": ("Device:Polyfuse", LIB + ":PTC_Radial_P5.08mm_W7.4mm_LayDown", "Polyfuse 1.0A (radial, P5.08)", F1),
}
HOLES = {  # 取付穴（テンプレートと同じ位置。基板の原点は左上 = (100, 50)）
    "H1": ("M3", 103, 53), "H2": ("M3", 147, 53), "H3": ("M3", 147, 97), "H4": ("M3", 103, 97),
    "H5": ("M2", 107, 53), "H6": ("M2", 143, 53), "H7": ("M2", 143, 97), "H8": ("M2", 107, 97),
}
for ref, (size, x, y) in HOLES.items():
    PARTS[ref] = ("Mechanical:MountingHole", LIB + ":MountingHole_%s_NPTH" % size, "MountingHole %s" % size, {})

ALL_NETS = sorted({n for p in PARTS.values() for n in p[3].values()})
