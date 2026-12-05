#!/usr/bin/env python3
# M5 の画面の記録 (host の SHOT で書いた JSON) を PNG にする (rev.68)。文字は Noto Sans CJK で描く (実機の efont とは字形が違う)
# 使い方: python3 tests/host/shot.py 画面.json 画面.png
import json, sys
from PIL import Image, ImageDraw, ImageFont
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
def col(c):
    return (((c >> 11) & 31) * 255 // 31, ((c >> 5) & 63) * 255 // 63, (c & 31) * 255 // 31)
_fc = {}
def font(px):
    px = max(6, int(round(px)))
    if px not in _fc:
        try: _fc[px] = ImageFont.truetype(FONT, px, index=0)
        except Exception: _fc[px] = ImageFont.load_default()
    return _fc[px]
def main(src, dst):
    d = json.load(open(src, encoding="utf-8"))
    img = Image.new("RGB", (d["w"], d["h"]), (0, 0, 0))
    for L in d["layers"]:
        lay = Image.new("RGB", (max(1, L["w"]), max(1, L["h"])), (0, 0, 0))
        g = ImageDraw.Draw(lay)
        for k, x, y, w, h, x2, y2, r, c, fid, ts, t in L["ops"]:
            cc = col(c)
            if k == "f" and w > 0 and h > 0: g.rectangle([x, y, x + w - 1, y + h - 1], fill=cc)
            elif k == "d" and w > 0 and h > 0: g.rectangle([x, y, x + w - 1, y + h - 1], outline=cc)
            elif k == "F" and w > 0 and h > 0: g.rounded_rectangle([x, y, x + w - 1, y + h - 1], radius=r, fill=cc)
            elif k == "D" and w > 0 and h > 0: g.rounded_rectangle([x, y, x + w - 1, y + h - 1], radius=r, outline=cc)
            elif k == "T": g.polygon([(x, y), (w, h), (x2, y2)], fill=cc)
            elif k == "t":
                base = 24 if fid == 24 else 16 if fid == 16 else 8
                g.text((x, y - base * ts * 0.12), t, fill=cc, font=font(base * ts))
        img.paste(lay, (L["x"], L["y"]))
    img.save(dst)
if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
