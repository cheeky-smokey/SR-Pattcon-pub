"""ソルダーレジスト（緑の絶縁膜）がかかる所と、開いている所（ランド）の図を作る（build_all.sh から呼ぶ）

  python3 mask_view.py <.kicad_pcb> <出力フォルダ>   → mask_front.png、mask_back.png、mask_both.png

濃い緑 = レジスト（下は基材）、明るい緑 = レジスト（下に銅）、金色 = レジストの開口（ランド。半田が付く所）、
白 = 穴。表は表から、裏は裏から見た向き。
"""
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_pcb import OUTLINE  # noqa: E402  基板の外形は PCB を作るスクリプトと同じものを使う

pcb, out = sys.argv[1], sys.argv[2]
W = 900                     # 基板の幅（px）
X0, X1 = min(x for x, _ in OUTLINE), max(x for x, _ in OUTLINE)
Y0, Y1 = min(y for _, y in OUTLINE), max(y for _, y in OUTLINE)
DARK, LIGHT, GOLD, HOLE, EDGE = (24, 92, 52), (58, 140, 86), (214, 172, 60), (255, 255, 255), (60, 60, 60)
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"


def layer_mask(layers, mirror, tmp, name, drill=0, white=False):
    """指定した層の描かれた所を白（255）にした L 画像。white=True なら、描かれた所のうち白い所（穴）だけ"""
    svg = os.path.join(tmp, name + ".svg")
    png = os.path.join(tmp, name + ".png")
    # 範囲は基板の外形の四角にそろえる（board_view.py と同じ。「基板の範囲」で書き出すと、辺からはみ出す XH の本体などの分だけ
    # 範囲が広がって外形の線とずれる）。ページ全体で書き出して viewBox を外形の四角に書き換え、裏は画像を左右に反転する
    cmd = ["kicad-cli", "pcb", "export", "svg", "-o", svg, "-l", layers, "--page-size-mode", "0",
           "--exclude-drawing-sheet", "--black-and-white", "--drill-shape-opt", str(drill), pcb]
    subprocess.run(cmd, check=True, capture_output=True)
    t = open(svg, encoding="utf-8").read()
    w, h = X1 - X0, Y1 - Y0
    head = re.search(r"<svg\b[^>]*>", t)
    tag = re.sub(r'width="[^"]*"', 'width="%gmm"' % w, head.group(0))
    tag = re.sub(r'height="[^"]*"', 'height="%gmm"' % h, tag)
    tag = re.sub(r'viewBox="[^"]*"', 'viewBox="%g %g %g %g"' % (X0, Y0, w, h), tag)
    open(svg, "w", encoding="utf-8").write(t[:head.start()] + tag + t[head.end():])
    subprocess.run(["rsvg-convert", "-w", str(W), svg, "-o", png], check=True)
    im = Image.open(png).convert("RGBA")
    if mirror:
        im = ImageOps.mirror(im)
    r, g, bb, a = im.split()
    a = a.point(lambda v: 255 if v > 100 else 0)     # 描かれた所だけ不透明
    if white:
        return ImageChops.multiply(a, r.point(lambda v: 255 if v > 200 else 0))
    return a


def to_px(x, y, s, mirror):
    return ((X1 - x) if mirror else (x - X0)) * s, (y - Y0) * s


def board_shape(size, mirror):
    s = size[0] / (X1 - X0)
    pts = [to_px(x, y, s, mirror)[0] for x, y in OUTLINE]
    ys = [to_px(x, y, s, mirror)[1] for x, y in OUTLINE]
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(list(zip(pts, ys)), fill=255)
    return m


def side(cu, mask, mirror, tmp, tag):
    cu_m = layer_mask(cu, mirror, tmp, tag + "_cu")
    op_m = layer_mask(mask, mirror, tmp, tag + "_mask")
    holes = layer_mask(cu, mirror, tmp, tag + "_holes", drill=2, white=True)   # 穴（パッドの中の白い所）
    size = cu_m.size
    bd = board_shape(size, mirror)
    img = Image.new("RGB", size, (255, 255, 255))
    img.paste(DARK, mask=bd)
    img.paste(LIGHT, mask=ImageChops.multiply(cu_m, bd))
    img.paste(GOLD, mask=ImageChops.multiply(op_m, bd))
    img.paste(HOLE, mask=holes)
    # NPTH（銅のない穴）は開口だけで銅がないので白にする
    npth = ImageChops.subtract(op_m, cu_m)
    img.paste(HOLE, mask=npth.point(lambda v: 255 if v > 0 else 0))
    d = ImageDraw.Draw(img)
    s = size[0] / (X1 - X0)
    pts = [to_px(x, y, s, mirror) for x, y in OUTLINE]
    d.line(pts + [pts[0]], fill=EDGE, width=2)
    return img


with tempfile.TemporaryDirectory() as tmp:
    f = side("F.Cu", "F.Mask", False, tmp, "f")
    b = side("B.Cu", "B.Mask", True, tmp, "b")
    for im, name in ((f, "mask_front.png"), (b, "mask_back.png")):
        im.save(os.path.join(out, name))
    gap, top, bottom = 40, 70, 120
    can = Image.new("RGB", (f.width + b.width + gap * 3, max(f.height, b.height) + top + bottom), (255, 255, 255))
    can.paste(f, (gap, top))
    can.paste(b, (gap * 2 + f.width, top))
    d = ImageDraw.Draw(can)
    big = ImageFont.truetype(FONT, 30)
    mid = ImageFont.truetype(FONT, 22)
    d.text((gap, 18), "表（表から見る）", font=big, fill=(0, 0, 0))
    d.text((gap * 2 + f.width, 18), "裏（裏から見る）", font=big, fill=(0, 0, 0))
    y = top + max(f.height, b.height) + 28
    x = gap
    for col, label in ((DARK, "レジストあり（下は基材）"), (LIGHT, "レジストあり（下に銅。配線・ベタ）"),
                       (GOLD, "レジストなし（ランド。半田が付く）"), (HOLE, "穴")):
        d.rectangle([x, y, x + 34, y + 34], fill=col, outline=(80, 80, 80))
        d.text((x + 44, y + 2), label, font=mid, fill=(0, 0, 0))
        x += 44 + int(d.textlength(label, font=mid)) + 40
    d.text((gap, y + 50), "ビアはレジストで覆う（テンティング）。レジストの開口はパッドと同じ大きさ（広げ幅 0 mm）。",
           font=mid, fill=(60, 60, 60))
    can.save(os.path.join(out, "mask_both.png"))
print("mask view ok:", out)
