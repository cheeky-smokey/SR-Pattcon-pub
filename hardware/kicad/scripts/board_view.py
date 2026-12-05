"""出来上がりの基板の外観イメージ（配線・レジスト・シルク・穴）を作る（build_all.sh から呼ぶ）

  python3 board_view.py <.kicad_pcb> <出力フォルダ>   → board_front.png、board_back.png、board_both.png

緑のレジスト（下に銅があると少し明るく、縁に段差の陰を付ける）、レジストの開口は半田メッキ（HASL）の銀色、
シルクは白（開口と穴には載らない）、穴は抜けて背景が見える。表は表から、裏は裏から見た向き。
部品は描かない（基板だけ）。色と陰影は見た目の目安で、メーカーの実物とは違う。
"""
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_pcb import OUTLINE  # noqa: E402  基板の外形は PCB を作るスクリプトと同じものを使う

pcb, out = sys.argv[1], sys.argv[2]
W = 1200                    # 基板の幅（px）。50 mm で 24 px/mm
X0, X1 = min(x for x, _ in OUTLINE), max(x for x, _ in OUTLINE)
Y0, Y1 = min(y for _, y in OUTLINE), max(y for _, y in OUTLINE)
MASK_BASE = (18, 88, 50)        # レジスト（下は基材）
MASK_CU = (34, 122, 70)         # レジスト（下に銅）
HASL = (206, 208, 204)          # 開口（半田メッキ）
HASL_DARK = (150, 152, 150)     # 開口の縁の陰
SILK = (246, 246, 240)
EDGE = (196, 186, 140)          # 基板の切り口（FR-4）
BG = (232, 234, 236)            # 背景（穴から見える）
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"


def layer_mask(layers, mirror, tmp, name, drill=0, white=False):
    """指定した層の描かれた所を 255 にした L 画像。white=True なら、描かれた所のうち白い所（穴）だけ。
    範囲はいつも基板の外形（OUTLINE）の四角にそろえる: ページ全体で書き出し（座標は基板の座標と同じ mm）、SVG の viewBox を
    外形の四角に書き換えてから画像にする（「基板の範囲」で書き出すと、辺からはみ出す部品（XH の本体など）の分だけ範囲が広がり、
    外形の線とずれる）。裏は書き出した画像を左右に反転する（裏から見た向き）"""
    svg = os.path.join(tmp, name + ".svg")
    png = os.path.join(tmp, name + ".png")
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
    r, _, _, a = im.split()
    a = a.point(lambda v: 255 if v > 100 else 0)
    if white:
        return ImageChops.multiply(a, r.point(lambda v: 255 if v > 200 else 0))
    return a


def to_px(x, y, s, mirror):
    return ((X1 - x) if mirror else (x - X0)) * s, (y - Y0) * s


def board_shape(size, mirror):
    s = size[0] / (X1 - X0)
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon([to_px(x, y, s, mirror) for x, y in OUTLINE], fill=255)
    return m


def shifted(m, dx, dy):
    return ImageChops.offset(m, dx, dy)


def edge_light(m, dx, dy):
    """m の縁のうち、(dx, dy) の向きの側だけ 255 にした L 画像（段差の光と陰）"""
    return ImageChops.subtract(m, shifted(m, dx, dy))


def side(cu, mask, silk, mirror, tmp, tag):
    cu_m = layer_mask(cu, mirror, tmp, tag + "_cu")
    op_m = layer_mask(mask, mirror, tmp, tag + "_mask")
    sk_m = layer_mask(silk, mirror, tmp, tag + "_silk")
    holes = layer_mask(cu, mirror, tmp, tag + "_holes", drill=2, white=True)     # めっき穴の中
    npth = ImageChops.subtract(op_m, cu_m).point(lambda v: 255 if v > 0 else 0)  # 銅のない穴（取付穴・位置決め穴）
    holes = ImageChops.lighter(holes, npth)
    size = cu_m.size
    bd = board_shape(size, mirror)

    img = Image.new("RGB", size, BG)
    img.paste(MASK_BASE, mask=bd)
    cu_in = ImageChops.multiply(cu_m, bd)
    img.paste(MASK_CU, mask=cu_in)
    # 銅の上のレジストの段差: 左上の縁を明るく、右下の縁を暗く
    hi = edge_light(cu_in, 2, 2).filter(ImageFilter.GaussianBlur(0.8))
    lo = edge_light(cu_in, -2, -2).filter(ImageFilter.GaussianBlur(0.8))
    img.paste((70, 160, 100), mask=hi.point(lambda v: int(v * 0.8)))
    img.paste((10, 60, 34), mask=lo.point(lambda v: int(v * 0.7)))
    # レジストの開口（半田メッキ）。縁に少し陰、中に少しつや
    op_in = ImageChops.multiply(op_m, bd)
    img.paste(HASL, mask=op_in)
    img.paste(HASL_DARK, mask=edge_light(op_in, -2, -2).filter(ImageFilter.GaussianBlur(0.7)))
    shine = op_in.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(2))
    img.paste((236, 238, 236), mask=edge_light(shine, 3, 3).point(lambda v: int(v * 0.6)))
    # シルク（開口と穴には載らない）
    sk = ImageChops.subtract(ImageChops.multiply(sk_m, bd), op_in)
    img.paste(SILK, mask=sk)
    # 穴: 抜けて背景が見える。めっき穴は内壁のめっき（暗い銀）、銅のない穴は基材の切り口の色の輪を付ける
    pth = ImageChops.subtract(holes, npth)
    img.paste(BG, mask=holes)
    for m, ring in ((pth, (96, 98, 98)), (npth, EDGE)):
        inner = m.filter(ImageFilter.MinFilter(5))
        img.paste(ring, mask=ImageChops.subtract(m, inner))
        img.paste((150, 152, 154), mask=edge_light(inner, -2, -2).filter(ImageFilter.GaussianBlur(0.6)))
    # 基板の切り口
    s = size[0] / (X1 - X0)
    pts = [to_px(x, y, s, mirror) for x, y in OUTLINE]
    ImageDraw.Draw(img).line(pts + [pts[0]], fill=EDGE, width=3)
    return img, bd


def with_shadow(img, bd, pad=30):
    """基板の下に落ちる影を付けて、背景の上に置く"""
    w, h = img.size
    can = Image.new("RGB", (w + pad * 2, h + pad * 2), BG)
    sh = Image.new("L", can.size, 0)
    sh.paste(bd.point(lambda v: int(v * 0.45)), (pad + 8, pad + 10))
    sh = sh.filter(ImageFilter.GaussianBlur(10))
    can.paste((90, 92, 96), mask=sh)
    can.paste(img, (pad, pad), mask=bd)
    return can


with tempfile.TemporaryDirectory() as tmp:
    f, fbd = side("F.Cu", "F.Mask", "F.SilkS", False, tmp, "f")
    b, bbd = side("B.Cu", "B.Mask", "B.SilkS", True, tmp, "b")
    f, b = with_shadow(f, fbd), with_shadow(b, bbd)
    f.save(os.path.join(out, "board_front.png"))
    b.save(os.path.join(out, "board_back.png"))
    gap, top, bottom = 20, 70, 60
    can = Image.new("RGB", (f.width + b.width + gap * 3, max(f.height, b.height) + top + bottom), BG)
    can.paste(f, (gap, top))
    can.paste(b, (gap * 2 + f.width, top))
    d = ImageDraw.Draw(can)
    big = ImageFont.truetype(FONT, 32)
    mid = ImageFont.truetype(FONT, 22)
    d.text((gap + 30, 20), "表（表から見る）", font=big, fill=(30, 30, 30))
    d.text((gap * 2 + f.width + 30, 20), "裏（裏から見る）", font=big, fill=(30, 30, 30))
    d.text((gap + 30, top + max(f.height, b.height) + 10),
           "外観イメージ（緑レジスト・白シルク・HASL。部品なし）。色と陰影は目安で、実物とは違います。",
           font=mid, fill=(70, 70, 70))
    can.save(os.path.join(out, "board_both.png"))
print("board view ok:", out)
