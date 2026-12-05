"""PCB の表・裏の画像（銅箔の上にシルク）を作る。kicad-cli・rsvg-convert・Pillow を使う

  python3 preview.py <.kicad_pcb> <出力フォルダ>
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image

pcb, out = sys.argv[1], sys.argv[2]
W = 800


def render(layers, mirror, tmp, name):
    svg = os.path.join(tmp, name + ".svg")
    png = os.path.join(tmp, name + ".png")
    cmd = ["kicad-cli", "pcb", "export", "svg", "-o", svg, "-l", layers, "--page-size-mode", "2",
           "--exclude-drawing-sheet", pcb]
    if mirror:
        cmd.insert(-1, "--mirror")
    subprocess.run(cmd, check=True, capture_output=True)
    subprocess.run(["rsvg-convert", "-w", str(W), svg, "-o", png], check=True)
    return Image.open(png).convert("RGBA")


with tempfile.TemporaryDirectory() as tmp:
    sides = {}
    for side, cu, silk, mirror in (("front", "F.Cu", "F.SilkS", False), ("back", "B.Cu", "B.SilkS", True)):
        base = Image.new("RGBA", render(cu + ",Edge.Cuts", mirror, tmp, side + "_cu").size, "white")
        img = Image.alpha_composite(base, render(cu + ",Edge.Cuts", mirror, tmp, side + "_cu"))
        img = Image.alpha_composite(img, render(silk, mirror, tmp, side + "_silk"))
        img.convert("RGB").save(os.path.join(out, "pcb_%s.png" % side))
        sides[side] = img
    a, b = sides["front"], sides["back"]
    both = Image.new("RGB", (a.width + b.width + 30, max(a.height, b.height)), "white")
    both.paste(a, (0, 0))
    both.paste(b, (a.width + 30, 0))
    both.save(os.path.join(out, "pcb_both.png"))
print("preview ok:", out)
